"""Schnelle Gesangstrennung und Wortzeiten.

Aufruf: analyze.py separate <mix.wav (44.1 kHz stereo)> <ordner>   schreibt vocals.flac, instrumental.flac
        analyze.py align <ordner>   liest words.json ({"lang", "lines"}), heard.json; schreibt alignment.json
Fortschritt: eine JSON-Zeile pro Schritt auf stdout.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
from num2words import num2words
from unidecode import unidecode

from aligner import align, find_anchors, place_backing, snap_to_onsets, split_backing, spread_squeezed

DEVICE = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
ENV_RATE = 100  # Huellkurve: Werte pro Sekunde


def progress(step, pct):
    print(json.dumps({"step": step, "pct": round(pct, 3)}), flush=True)


def normalize(word, lang):
    """Wort -> Kleinbuchstaben a-z und Apostroph, wie das Modell sie kennt."""
    def spell(m):
        try:
            return " " + num2words(int(m.group()), lang=lang) + " "
        except (NotImplementedError, OverflowError, ValueError):
            return " " + num2words(int(m.group()), lang="en") + " "
    word = word.replace("&", " und " if lang == "de" else " and ")
    word = re.sub(r"[0-9]{1,12}", spell, word)
    return re.sub(r"[^a-z']", "", unidecode(word).lower().replace("`", "'")).strip("'")


def separate(mix):
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    model = get_model("htdemucs").eval()
    ref = mix.mean(0)
    mean, std = ref.mean(), ref.std() + 1e-8
    x = (mix - mean) / std
    n, chunk, pad = x.shape[1], 40 * 44100, 2 * 44100
    vocals = torch.zeros_like(x)
    for start in range(0, n, chunk):
        a, b = max(0, start - pad), min(n, start + chunk + pad)
        with torch.no_grad():
            out = apply_model(model, x[None, :, a:b], device=DEVICE, split=True, overlap=0.15)[0]
        end = min(n, start + chunk)
        vocals[:, start:end] = out[model.sources.index("vocals"), :, start - a:end - a].cpu()
        progress("separate", end / n)
    vocals = vocals * std + mean
    return vocals, mix - vocals


def acoustic_model(lang):
    """Modell, Vokabular und Umrechnung auf [blank, Zeichen...].

    Fuer Englisch gibt es ein Spezialmodell, das Gesang deutlich genauer trifft;
    alles andere uebernimmt das mehrsprachige MMS.
    """
    if lang == "en":
        from torchaudio.pipelines import WAV2VEC2_ASR_LARGE_LV60K_960H as bundle

        vocab = {c.lower(): i - 1 for i, c in enumerate(bundle.get_labels()) if i > 1}

        def convert(em):  # Wortgrenze "|" zaehlt als Pause
            return torch.cat([torch.logaddexp(em[:, :1], em[:, 1:2]), em[:, 2:]], 1)
        return bundle.get_model(), vocab, convert
    from torchaudio.pipelines import MMS_FA

    return MMS_FA.get_model(with_star=False), MMS_FA.get_dict(star=None), lambda em: em


def emissions(wave16, lang):
    model, vocab, convert = acoustic_model(lang)
    model = model.eval().to(DEVICE)
    hop, chunk, pad = 320, 1000, 100  # Frames a 20 ms
    total = max(1, wave16.shape[0] // hop)
    parts = []
    for f in range(0, total, chunk):
        a = max(0, f - pad)
        end = min(total, f + chunk)
        b = min(total, end + pad)
        seg = wave16[a * hop:b * hop + 80]  # 80: Rest des 400er-Fensters
        if seg.shape[0] < 400:
            seg = torch.nn.functional.pad(seg, (0, 400 - seg.shape[0]))
        if lang == "en":
            seg = (seg - seg.mean()) / (seg.std() + 1e-6)
        with torch.inference_mode():
            em, _ = model(seg[None].to(DEVICE))
        em = convert(torch.log_softmax(em[0].float().cpu(), -1))
        want = end - f
        piece = em[f - a:f - a + want]
        if piece.shape[0] < want:
            fill = torch.full((want - piece.shape[0], em.shape[1]), -20.0)
            fill[:, 0] = 0.0
            piece = torch.cat([piece, fill])
        parts.append(piece)
        progress("align", 0.9 * end / total)
    return torch.cat(parts).numpy(), vocab


def onset_strength(wave):
    """Wie deutlich setzt gerade ein neuer Laut ein? 100 Werte pro Sekunde, z-normiert."""
    spec = torch.stft(wave, 2048, 441, window=torch.hann_window(2048), return_complex=True).abs()
    level = torch.log1p(50 * spec[4:400])
    flux = torch.relu(level[:, 3:] - level[:, :-3]).mean(0).numpy()
    flux = np.concatenate([[0, 0], flux])
    return (flux - flux.mean()) / (flux.std() + 1e-9)


def envelope(wave, rate):
    hop = rate // ENV_RATE
    n = wave.shape[0] // hop
    return np.sqrt((wave[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)


def align_song(em, vocab, onset, lines, lang, heard, duration):
    """Liefert (hauptwoerter, phrasen): {wortindex: zeit} und [(wortindizes, zeiten), ...]."""
    words = [normalize(w, lang) for line in lines for w in line]
    backing = split_backing(lines)
    main = [i for i in range(len(words)) if not backing[i]]
    pos = {w: k for k, w in enumerate(main)}
    ends, phrases, at = set(), [], 0
    for line in lines:
        ids = range(at, at + len(line))
        inside = [pos[i] for i in ids if i in pos]
        if inside:
            ends.add(inside[-1])
        for i in ids:
            if not backing[i]:
                continue
            if i > at and backing[i - 1]:
                phrases[-1][0].append(i)
            else:
                phrases.append(([i], None))
        at += len(line)
    texts = [words[i] for i in main]
    anchors = find_anchors(texts, [(normalize(w, lang), a, b) for w, a, b in heard])
    print(f"Anker: {len(anchors)} von {len(texts)} Woertern", file=sys.stderr)
    found = align(em, texts, ends, vocab, anchors)
    found = snap_to_onsets(spread_squeezed(found, texts), onset)
    times = dict(zip(main, found))
    known = {i: f for i, f in times.items() if f}
    phrases = [(ids, max((i for i in known if i < ids[0]), default=None)) for ids, _ in phrases]
    placed = place_backing(em, vocab, words, phrases, known, duration)
    return times, [(ids, snap_to_onsets(f, onset)) for (ids, _), f in zip(phrases, placed)]


def finish(found, env, duration, stops=()):
    """Luecken fuellen und Wortenden bis zum Ausklingen des Tons verlaengern.

    stops: Einsaetze der Zweitstimme; deren Ton soll das Hauptwort nicht verlaengern.
    """
    n = len(found)
    words = [None if f is None else
             {"start": f[0], "end": f[1], "score": round(float(f[2]), 3)} for f in found]
    known = [i for i in range(n) if words[i]]
    for i in range(n):
        if words[i] is None:  # z. B. ein einzelner Gedankenstrich
            prev = words[i - 1]["end"] if i else max(0, words[known[0]]["start"] - 0.1)
            nxt = next((words[k]["start"] for k in known if k > i), duration)
            words[i] = {"start": prev, "end": min(nxt, prev + 0.1), "score": 1.0}
    loud = np.percentile(env, 95) if len(env) else 1.0
    for i, cur in enumerate(words):
        limit = words[i + 1]["start"] if i + 1 < n else duration
        if limit - cur["end"] < 0.3:
            cur["end"] = limit if i + 1 < n else cur["end"]
        else:
            k = int(cur["end"] * ENV_RATE)
            other = min((s for s in stops if s > cur["start"] + 0.04), default=limit)
            stop = min(len(env), int(min(limit, other, cur["end"] + 4) * ENV_RATE))
            while k < stop and env[k] > loud * 0.12:
                k += 1
            cur["end"] = max(cur["end"], k / ENV_RATE)
        cur["end"] = min(max(cur["end"], cur["start"] + 0.04), duration)
        cur["start"], cur["end"] = round(cur["start"], 3), round(cur["end"], 3)
    return words


def run_separate(src, out):
    audio, rate = sf.read(src, dtype="float32", always_2d=True)
    assert rate == 44100 and audio.shape[1] == 2
    progress("separate", 0)
    for name, wave in zip(("vocals", "instrumental"), separate(torch.from_numpy(audio.T.copy()))):
        sf.write(out / f"{name}.flac", wave.clamp(-1, 1).numpy().T, rate, subtype="PCM_16")


def run_align(out):
    spec = json.loads((out / "words.json").read_text(encoding="utf-8"))
    heard = out / "heard.json"
    heard = json.loads(heard.read_text(encoding="utf-8")) if heard.exists() else []
    vocals, rate = sf.read(out / "vocals.flac", dtype="float32", always_2d=True)
    duration = vocals.shape[0] / rate
    mono = torch.from_numpy(vocals.mean(1).copy())
    progress("align", 0)
    em, vocab = emissions(AF.resample(mono, rate, 16000), spec["lang"])
    times, phrases = align_song(em, vocab, onset_strength(mono), spec["lines"], spec["lang"], heard, duration)
    words = finish(list(times.values()), envelope(mono.numpy(), rate), duration, [f[0][0] for _, f in phrases])
    for i, w in zip(times, words):
        w["i"] = i
    # Zweitstimme: eigene Spur, darf sich mit dem Hauptgesang ueberschneiden
    echo, echo_starts = [], []
    for ids, found in phrases:
        echo_starts.append(len(echo))
        for i, (a, b, conf) in zip(ids, found):
            a = min(a, duration - 0.04)
            echo.append({"start": round(a, 3), "end": round(min(duration, max(b, a + 0.04)), 3), "score": round(float(conf), 3), "i": i})
    instrumental, _ = sf.read(out / "instrumental.flac", dtype="float32", always_2d=True)
    env = envelope(instrumental.mean(1), rate)
    env = env[:len(env) // 5 * 5].reshape(-1, 5).mean(1)  # 20 Werte pro Sekunde
    env = np.clip(env / (np.percentile(env, 98) + 1e-9), 0, 1) if len(env) else env
    (out / "alignment.json").write_text(json.dumps(
        {"duration": duration, "words": words, "echo": echo, "echoStarts": echo_starts, "levels": [round(float(v), 2) for v in env]}))
    progress("align", 1)


def main():
    if sys.argv[1] == "separate":
        run_separate(Path(sys.argv[2]), Path(sys.argv[3]))
    else:
        run_align(Path(sys.argv[2]))


if __name__ == "__main__":
    try:
        main()
    except ValueError as e:
        print(json.dumps({"error": str(e)}), flush=True)
        sys.exit(1)
