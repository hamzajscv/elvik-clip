"""Build per-clip subtitle files from stored transcripts or edited text."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from ..models import Clip
from . import storage

_SENTENCE = re.compile(r"[^.!?؟。；;]+[.!?؟。；;]?\s*", re.UNICODE)


def _edited_cues(text: str, start: float, end: float) -> list[dict]:
    """User-edited subtitle text has no timings: distribute sentences evenly."""
    pieces = [p.strip() for p in _SENTENCE.findall(text) if p.strip()]
    if not pieces:
        return []
    duration = max(0.5, end - start)
    step = duration / len(pieces)
    cues = []
    for i, piece in enumerate(pieces):
        cues.append({
            "id": i, "start": round(start + i * step, 3),
            "end": round(min(end, start + (i + 1) * step - 0.05), 3),
            "text": piece, "words": [],
        })
    return cues


def clip_cues(transcript: dict[str, Any], clip: Clip) -> list[dict]:
    """Return subtitles timed to the clip window (clip-relative timestamps)."""
    start, end = float(clip.start), float(clip.end)
    if clip.subtitle_text and clip.subtitle_text.strip():
        return _edited_cues(clip.subtitle_text, 0.0, max(0.5, end - start))
    cues: list[dict] = []
    for seg in (transcript or {}).get("segments", []):
        s = float(seg.get("start", 0))
        e = float(seg.get("end", 0))
        if e < start or s > end:
            continue
        words = []
        for w in seg.get("words", []) or []:
            ws, we = float(w.get("start", 0)), float(w.get("end", 0))
            if ws >= start and we <= end:
                words.append({**w, "start": round(ws - start, 3), "end": round(we - start, 3)})
        cues.append({
            "id": len(cues),
            "start": round(max(0.0, s - start), 3),
            "end": round(min(end - start, e - start), 3),
            "text": str(seg.get("text", "")).strip(),
            "words": words,
        })
    return [c for c in cues if c["end"] > c["start"]]


def build_clip_srt(
    transcript: dict[str, Any], clip: Clip, work_dir: Path, language: str | None
) -> Path | None:
    cues = clip_cues(transcript, clip)
    if not cues:
        return None
    from ..pipeline.subtitles import write_srt

    target = work_dir / storage.new_temp_filename(".srt")
    return Path(write_srt(
        {"language": language or (transcript or {}).get("language"), "segments": cues},
        str(target),
    ))


def build_clip_vtt(
    transcript: dict[str, Any], clip: Clip, language: str | None
) -> str:
    """Render VTT text in memory for download (supports word highlighting + RTL)."""
    cues = clip_cues(transcript, clip)
    if not cues:
        return "WEBVTT\n\n"
    from ..pipeline.subtitles import build_vtt_text

    lang = language or (transcript or {}).get("language")
    return build_vtt_text(
        {"language": lang, "segments": cues}, highlight_words=True
    )
