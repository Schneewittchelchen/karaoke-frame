"""Songtext auf Emissionen ausrichten, mit Ankerpunkten aus einer Transkription.

Reines Rechnen ohne Modelle, damit es sich schnell testen laesst.
"""
from difflib import SequenceMatcher

import numpy as np

FRAME = 0.02


def split_backing(lines):
    """True je Wort, das in Klammern neben Hauptgesang steht (Zweitstimme)."""
    out = []
    for line in lines:
        depth, flags = 0, []
        for word in line:
            depth += word.count("(")
            flags.append(depth > 0)
            depth = max(0, depth - word.count(")"))
        out += [False] * len(line) if all(flags) else flags
    return out


def similarity(a, b):
    if a == b:
        return 1.0
    return SequenceMatcher(None, a, b, autojunk=False).ratio()


def find_anchors(words, heard, run=3):
    """Gemeinsame Folgen von Songtext und Gehoertem: {wortindex: (start, ende)}.

    words: normalisierte Woerter, heard: [(normalisiert, start, ende), ...]
    """
    n, m = len(words), len(heard)
    if not n or not m:
        return {}
    cache = {}
    sim = np.array([[cache.setdefault((a, h[0]), similarity(a, h[0]) if a and h[0] else 0.0)
                     for h in heard] for a in words])
    gain = np.where(sim >= 0.75, 2 * sim, -1.5)
    score = np.zeros((n + 1, m + 1))
    score[:, 0] = -0.6 * np.arange(n + 1)
    score[0, :] = -0.4 * np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            score[i, j] = max(score[i - 1, j - 1] + gain[i - 1, j - 1],
                              score[i - 1, j] - 0.6, score[i, j - 1] - 0.4)
    pairs, i, j = [], n, m
    while i and j:
        if abs(score[i, j] - score[i - 1, j - 1] - gain[i - 1, j - 1]) < 1e-9:
            if sim[i - 1, j - 1] >= 0.75:
                pairs.append((i - 1, j - 1))
            i, j = i - 1, j - 1
        elif abs(score[i, j] - score[i - 1, j] + 0.6) < 1e-9:
            i -= 1
        else:
            j -= 1
    pairs.reverse()
    # Einzelne Treffer ("I", "the") sind oft Zufall: nur zusammenhaengende Folgen zaehlen.
    anchors, group = {}, []
    for p in pairs + [(10**9, 10**9)]:
        if group and (p[0] - group[-1][0] > 2 or p[1] - group[-1][1] > 2):
            if len(group) >= run:
                anchors.update({a: heard[b][1:3] for a, b in group})
            group = []
        group.append(p)
    return anchors


def viterbi(em, tokens, windows):
    """CTC-Pfad mit Zeitfenstern. em: [T, V] log-Wahrscheinlichkeiten, 0 = blank.

    windows: je Token (von, bis) in Frames oder None. Liefert (von, bis, sicherheit) je Token.
    """
    T, L = em.shape[0], len(tokens)
    S = 2 * L + 1
    ids = np.zeros(S, dtype=int)
    ids[1::2] = tokens
    lo, hi = np.zeros(S), np.full(S, T)
    for k, w in enumerate(windows):
        if w:
            lo[2 * k + 1], hi[2 * k + 1] = w
    skip = np.zeros(S, dtype=bool)
    skip[3::2] = ids[3::2] != ids[1:-2:2]
    back = np.zeros((T, S), dtype=np.int8)
    cur = np.full(S, -np.inf)
    cur[0], cur[1] = em[0, 0], em[0, ids[1]]
    for t in range(1, T):
        one = np.concatenate([[-np.inf], cur[:-1]])
        two = np.where(skip, np.concatenate([[-np.inf, -np.inf], cur[:-2]]), -np.inf)
        best = np.maximum(np.maximum(cur, one), two)
        back[t] = np.where(best == cur, 0, np.where(best == one, 1, 2))
        cur = best + em[t, ids] - 6.0 * ((t < lo) | (t >= hi))
    s = S - 1 if cur[S - 1] >= cur[S - 2] else S - 2
    first, last, total = [None] * L, [0] * L, [0.0] * L
    for t in range(T - 1, -1, -1):
        if s % 2:
            k = s // 2
            if first[k] is None:
                last[k] = t + 1
            first[k] = t
            total[k] += float(np.exp(em[t, ids[s]]))
        s -= int(back[t, s])
    if any(f is None for f in first):
        raise ValueError("Der Songtext ist zu lang fuer diese Audiodatei.")
    return [(first[k], last[k], total[k] / (last[k] - first[k])) for k in range(L)]


def align(em, words, line_ends, vocab, anchors, slack=0.3, trust=0.05, early=0.1):
    """Liefert je Wort [start, ende, sicherheit] oder None (nichts Lesbares)."""
    # Whisper laesst Woerter im Schnitt 0,1 s zu frueh beginnen (gemessen an Toneinsaetzen).
    anchors = {i: (a + min(early, (b - a) / 2), b) for i, (a, b) in anchors.items()}
    star = em.shape[1]
    em = np.concatenate([em, np.full((em.shape[0], 1), -0.7, dtype=em.dtype)], 1)
    tokens, owner, windows = [star], [-1], [None]
    for i, word in enumerate(words):
        ids = [vocab[c] for c in word if c in vocab]
        for k, tok in enumerate(ids):
            tokens.append(tok)
            owner.append(i)
            a = anchors.get(i)
            windows.append(a and (int((a[0] - slack) / FRAME),
                                  int(((a[0] if k == 0 else a[1]) + slack) / FRAME) + 1))
        if i in line_ends and tokens[-1] != star:
            tokens.append(star)
            owner.append(-1)
            windows.append(None)
    if len(tokens) < 3:
        raise ValueError("Im Songtext wurden keine lesbaren Woerter gefunden.")
    found = [None] * len(words)
    for o, (a, b, p) in zip(owner, viterbi(em, tokens, windows)):
        if o < 0:
            continue
        if found[o] is None:
            found[o] = [a * FRAME, b * FRAME, p * (b - a), b - a]
        else:
            found[o][1] = b * FRAME
            found[o][2] += p * (b - a)
            found[o][3] += b - a
    out = []
    for i, f in enumerate(found):
        if f is None:
            out.append(None)
            continue
        start, end, conf = f[0], f[1], f[2] / f[3]
        if i in anchors:
            # Zwei Modelle stimmen ueberein; nur ohne jedes Signal gilt die Transkription.
            if conf < trust:
                start, end = anchors[i]
            conf = max(conf, 0.6)
        out.append([start, max(end, start + FRAME), conf])
    return out


def spread_squeezed(found, words, min_char=0.035):
    """Unmoeglich schnelle, unsichere Passagen gleichmaessig zwischen sicheren Woertern verteilen."""
    n = len(found)
    sure = [i for i in range(n) if found[i] and found[i][2] >= 0.45]
    for a, b in zip([-1] + sure, sure + [n]):
        idx = [i for i in range(a + 1, b) if found[i]]
        if len(idx) < 2:
            continue
        need = [max(0.12, len(words[i]) * min_char) for i in idx]
        starts = [found[i][0] for i in idx] + ([found[b][0]] if b < n else [found[idx[-1]][1]])
        if not any(starts[k + 3] - starts[k] < sum(need[k:k + 3]) for k in range(len(idx) - 2)):
            continue
        left = found[a][1] if a >= 0 else found[idx[0]][0]
        right = found[b][0] if b < n else max(found[idx[-1]][1], left + sum(need))
        if right - left < 0.05 * len(idx):
            continue
        scale, t = (right - left) / sum(need), left
        scale = min(scale, 3.0)
        for i, d in zip(idx, need):
            found[i][0], found[i][1] = t, t + d * scale
            t += d * scale
    return found


def snap_to_onsets(found, onset, reach=0.05, weight=1.0):
    """Wortanfaenge auf den naechsten deutlichen Toneinsatz ziehen (onset: 100 Werte/s, z-normiert)."""
    out = [None if f is None else list(f) for f in found]
    prev = -0.04
    for i, f in enumerate(out):
        if f is None:
            continue
        f[0] = max(f[0], prev + 0.04)  # Reihenfolge sichern
        f[1] = max(f[1], f[0] + 0.02)
        lo, hi = max(prev + 0.04, f[0] - reach), min(f[1] - 0.04, f[0] + reach)
        ks = range(int(np.ceil(lo * 100)), min(int(hi * 100) + 1, len(onset)))
        if len(ks):
            cost = [onset[k] - weight * abs(k / 100 - f[0]) / reach for k in ks]
            k = ks[int(np.argmax(cost))]
            if onset[k] > 1.0:
                f[0] = k / 100
        prev = f[0]
    for a, b in zip(out, out[1:]):
        if a and b:
            a[1] = max(a[0] + 0.02, min(a[1], b[0]) if a[1] > b[0] else a[1])
    return out


def align_phrase(em, words, vocab, start, stop):
    """Eine kurze Phrase frei im Zeitfenster [start, stop] suchen: [[start, ende, sicherheit], ...]."""
    a, b = max(0, int(start / FRAME)), min(em.shape[0], int(stop / FRAME))
    if b - a < 2 * sum(len(w) for w in words) + 4:
        return None
    try:
        found = align(em[a:b], words, {len(words) - 1}, vocab, {})
    except ValueError:
        return None
    return [None if f is None else [f[0] + a * FRAME, f[1] + a * FRAME, f[2]] for f in found]


def place_backing(em, vocab, words, phrases, main, duration):
    """Zweitstimmen unabhaengig vom Hauptgesang einordnen, sie duerfen gleichzeitig laufen.

    phrases: [(wortindizes, Hauptwort davor oder None), ...], main: {wortindex: [start, ende, ...]}
    Liefert je Phrase [[start, ende, sicherheit], ...].
    """
    out, busy = [], 0.0
    for q, (ids, before) in enumerate(phrases):
        n = len(ids)
        if before is None:
            first = min(main.values())[0] if main else 0.0
            lo, follow = max(0.0, first - 3.0), max(0.0, first - 0.25 * n)
        else:
            follow = min(main[before][1], main[before][0] + 0.6)
            lo = follow - 0.05
        lo = min(max(busy, lo), duration)
        # Enges Fenster: Ein Einwurf folgt direkt auf sein Hauptwort und endet, bevor der naechste dran ist
        hi = lo + 0.25 * n + 0.7 + (2.5 if before is None else 0)
        after = phrases[q + 1][1] if q + 1 < len(phrases) else None
        if after is not None:
            hi = max(min(hi, main[after][1] + 0.2), lo + 0.18 * n)
        hi = min(duration, hi)
        found = align_phrase(em, [words[i] for i in ids], vocab, lo, hi)
        if not found or np.mean([f[2] for f in found if f]) < 0.12:
            # Nichts zu hoeren: direkt hinter das Hauptwort legen und als unsicher markieren
            t = min(max(busy, follow), max(busy, duration - 0.06 * n))
            step = min(0.25, max(0.04, (duration - t) / n))
            found = [[t + k * step, t + (k + 1) * step, 0.1] for k in range(n)]
        for k, f in enumerate(found):
            if f is None:  # z. B. ein einzelner Gedankenstrich
                at = found[k - 1][1] if k else lo
                found[k] = [at, at + 0.04, 1.0]
        out.append(found)
        busy = found[-1][1]
    return out
