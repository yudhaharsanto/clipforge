#!/usr/bin/env python3
"""
ClipForge local transcription via faster-whisper.

Usage:
    python transcribe.py <audio_path> [--model small] [--language auto] [--device auto]

Emits a single JSON object to stdout:
    {"language": "en", "text": "...", "words": [{"word": "Hi", "start": 0.0, "end": 0.4}, ...]}

All progress/log output goes to stderr so stdout stays clean JSON.
"""
import sys
import json
import argparse


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--model", default="small")
    ap.add_argument("--language", default="auto")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--compute-type", default="")
    args = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except Exception as e:  # pragma: no cover
        log(f"ERROR: faster-whisper not installed: {e}")
        return 2

    device = args.device
    compute_type = args.compute_type
    if device == "auto":
        # CTranslate2 picks CPU unless CUDA is present; default to a safe combo.
        device = "cpu"
    if not compute_type:
        compute_type = "int8" if device == "cpu" else "float16"

    language = None if args.language in ("", "auto") else args.language

    log(f"Loading model '{args.model}' on {device} ({compute_type})…")
    model = WhisperModel(args.model, device=device, compute_type=compute_type)

    log("Transcribing…")
    segments, info = model.transcribe(
        args.audio,
        language=language,
        word_timestamps=True,
        vad_filter=True,
    )

    words = []
    text_parts = []
    for seg in segments:
        if seg.words:
            for w in seg.words:
                token = (w.word or "").strip()
                if not token:
                    continue
                words.append(
                    {"word": token, "start": round(float(w.start), 3), "end": round(float(w.end), 3)}
                )
        if seg.text:
            text_parts.append(seg.text.strip())
        # Periodic heartbeat so the parent process sees progress.
        log(f"  …{seg.end:.1f}s")

    out = {
        "language": info.language,
        "text": " ".join(text_parts).strip(),
        "words": words,
    }
    json.dump(out, sys.stdout, ensure_ascii=False)
    sys.stdout.flush()
    log(f"Done: {len(words)} words, language={info.language}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
