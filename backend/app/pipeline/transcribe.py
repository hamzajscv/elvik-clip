"""Speech transcription with faster-whisper (CTranslate2).

The external dependency is imported lazily so the rest of the pipeline keeps
working when the optional model runtime / weights are not installed. Models
are cached per (size, device, download_root) for the lifetime of the process.
"""

from __future__ import annotations

import importlib.util
import math
import os
from typing import Any, Callable

DEFAULT_DOWNLOAD_ROOT = os.path.join(
    os.environ.get("XDG_CACHE_HOME", os.path.join(os.path.expanduser("~"), ".cache")),
    "elvik-clip",
    "whisper",
)

_MODEL_CACHE: dict[tuple[str, str, str], Any] = {}


class TranscriptionError(Exception):
    """Raised when the model or the audio input cannot be processed."""


def _download_root() -> str:
    return os.environ.get("ELVIK_MODEL_DIR") or DEFAULT_DOWNLOAD_ROOT


def _resolve_device(device: str) -> str:
    requested = (device or "auto").strip().lower()
    if requested.startswith("cuda") or requested.startswith("gpu"):
        return "cuda" if requested == "gpu" else requested
    if requested in ("auto", "cpu", ""):
        if requested == "auto" and importlib.util.find_spec("torch") is not None:
            try:
                import torch  # type: ignore

                if torch.cuda.is_available():
                    return "cuda"
            except Exception:
                pass
        return "cpu"
    return requested  # mps, etc. – let faster-whisper validate it


def _get_model(size: str, device: str) -> Any:
    resolved = _resolve_device(device)
    root = _download_root()
    key = (str(size), resolved, root)
    if key not in _MODEL_CACHE:
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            raise TranscriptionError(
                "faster-whisper is not installed; install it to enable transcription"
            ) from exc
        # float16 is used only when CUDA was explicitly requested by the caller.
        explicit_cuda = (device or "").strip().lower().startswith(("cuda", "gpu"))
        compute_type = "float16" if explicit_cuda and resolved.startswith("cuda") else "int8"
        try:
            _MODEL_CACHE[key] = WhisperModel(
                size,
                device=resolved,
                compute_type=compute_type,
                download_root=root,
            )
        except Exception as exc:
            raise TranscriptionError(
                f"Could not load whisper model '{size}' on {resolved}: {exc}"
            ) from exc
    return _MODEL_CACHE[key]


def _finite(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def _clamp_time(value: Any, duration: float) -> float:
    return min(max(_finite(value), 0.0), duration)


def _notify(callback: Callable[[dict], None] | None, payload: dict) -> None:
    if callback is None:
        return
    try:
        callback(payload)
    except Exception:
        # A broken UI callback must never abort a long transcription.
        pass


def transcribe_audio(
    audio_path: str,
    language: str | None = None,
    model_size: str = "tiny",
    device: str = "auto",
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    """Transcribe *audio_path*, returning segments with word-level timings.

    ``language=None`` enables auto-detection. Long recordings are handled by
    faster-whisper's own streaming/chunking logic; no text is fabricated.
    """
    if not isinstance(audio_path, str) or not audio_path:
        raise TranscriptionError("A non-empty audio path is required")
    if not os.path.isfile(audio_path):
        raise TranscriptionError(f"Audio file not found: {audio_path}")

    model = _get_model(model_size, device)
    _notify(progress_callback, {"stage": "transcribing", "position": 0.0, "duration": 0.0})

    try:
        segments_iter, info = model.transcribe(
            audio_path,
            language=language,
            beam_size=5,
            vad_filter=True,
            word_timestamps=True,
            condition_on_previous_text=False,
        )
    except Exception as exc:
        raise TranscriptionError(f"Transcription failed to start: {exc}") from exc

    detected_language = str(getattr(info, "language", language or "") or "")
    language_probability = _finite(getattr(info, "language_probability", 0.0))
    duration = _finite(getattr(info, "duration", 0.0))

    out_segments: list[dict] = []
    texts: list[str] = []
    last_reported = -5.0
    try:
        for segment in segments_iter:
            text = str(getattr(segment, "text", "") or "").strip()
            if not text:
                continue
            start = _clamp_time(getattr(segment, "start", 0.0), duration) if duration else _finite(getattr(segment, "start", 0.0))
            end = _clamp_time(getattr(segment, "end", 0.0), duration) if duration else _finite(getattr(segment, "end", 0.0))
            if end < start:
                start, end = end, start

            words: list[dict] = []
            for word in getattr(segment, "words", None) or []:
                word_text = str(getattr(word, "word", "") or "").strip()
                if not word_text:
                    continue
                w_start = _clamp_time(getattr(word, "start", 0.0), duration) if duration else _finite(getattr(word, "start", 0.0))
                w_end = _clamp_time(getattr(word, "end", 0.0), duration) if duration else _finite(getattr(word, "end", 0.0))
                if w_end < w_start:
                    w_start, w_end = w_end, w_start
                words.append(
                    {
                        "word": word_text,
                        "start": w_start,
                        "end": w_end,
                        "probability": min(1.0, max(0.0, _finite(getattr(word, "probability", 0.0)))),
                    }
                )

            out_segments.append(
                {
                    "start": start,
                    "end": end,
                    "text": text,
                    "words": words,
                }
            )
            texts.append(text)
            if duration > 0 and end - last_reported >= 5.0:
                last_reported = end
                _notify(
                    progress_callback,
                    {"stage": "transcribing", "position": end, "duration": duration},
                )
    except TranscriptionError:
        raise
    except Exception as exc:
        raise TranscriptionError(f"Transcription failed while decoding audio: {exc}") from exc

    if duration <= 0 and out_segments:
        duration = max(seg["end"] for seg in out_segments)

    _notify(
        progress_callback,
        {"stage": "transcribing", "position": duration, "duration": duration},
    )

    return {
        "language": detected_language,
        "language_probability": language_probability,
        "duration": float(duration),
        "segments": out_segments,
        "text": " ".join(texts),
    }
