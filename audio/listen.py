"""Transkribiert den Gesang mit Wortzeiten. Eigener Prozess, damit der Speicher danach frei ist.

Auf Macs mit Apple-Chip laeuft Whisper mit MLX auf der Grafikeinheit, sonst mit faster-whisper
(NVIDIA oder Prozessor). Aufruf: listen.py <gesang.flac> <ausgabe.json> <sprache|auto>
"""
import json
import platform
import sys

import soundfile as sf
import torch
import torchaudio.functional as AF

MLX = platform.system() == "Darwin" and platform.machine() == "arm64"
MLX_MODEL = "mlx-community/whisper-large-v3-turbo"
FASTER_MODEL = "large-v3-turbo"


def download():
    if MLX:
        from huggingface_hub import snapshot_download
        snapshot_download(MLX_MODEL)
    else:
        from faster_whisper import download_model
        download_model(FASTER_MODEL)


def with_mlx(wave, lang):
    import mlx_whisper

    result = mlx_whisper.transcribe(wave, path_or_hf_repo=MLX_MODEL, language=lang, word_timestamps=True,
                                    condition_on_previous_text=False, verbose=None)
    return [(w["word"], w["start"], w["end"]) for seg in result["segments"] for w in seg.get("words", [])]


def with_faster(wave, lang, model=FASTER_MODEL):
    from faster_whisper import WhisperModel

    def run(device, kind):
        segments, _ = WhisperModel(model, device=device, compute_type=kind).transcribe(
            wave, language=lang, word_timestamps=True, condition_on_previous_text=False)
        return [(w.word, w.start, w.end) for seg in segments for w in seg.words or []]
    if torch.cuda.is_available():
        try:
            return run("cuda", "float16")
        except (RuntimeError, ValueError) as e:  # z. B. fehlende CUDA-Bibliotheken
            print(f"Whisper laeuft auf dem Prozessor: {e}", file=sys.stderr)
    return run("cpu", "int8")


def main():
    src, out, lang = sys.argv[1:4]
    wave, rate = sf.read(src, dtype="float32", always_2d=True)
    wave = AF.resample(torch.from_numpy(wave.mean(1).copy()), rate, 16000).numpy()
    words = (with_mlx if MLX else with_faster)(wave, None if lang == "auto" else lang)
    with open(out, "w", encoding="utf-8") as f:
        json.dump([[w, float(a), float(b)] for w, a, b in words if b > a], f)


if __name__ == "__main__":
    main()
