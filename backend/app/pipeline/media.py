"""Lightweight media inspection using ffprobe.

No frame or audio data is ever loaded into Python memory: ffprobe emits JSON
metadata, which is parsed and reduced to a small, predictable dictionary.
"""

from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
from typing import Any

FFPROBE_TIMEOUT = 60


def _tool_path(name: str) -> str:
    """Resolve a CLI tool to a real executable.

    Some Windows installations expose ``ffmpeg``/``ffprobe`` as ``.cmd``
    shims, which ``CreateProcess`` cannot launch from an argument list. Read
    the shim and return the real ``.exe`` it delegates to when possible.
    """
    found = shutil.which(name)
    if not found:
        return name
    if not found.lower().endswith((".cmd", ".bat")):
        return found
    try:
        with open(found, "r", encoding="utf-8", errors="ignore") as handle:
            content = handle.read()
        for match in re.finditer(r'"([A-Za-z]:\\[^"\r\n]+?\.exe)"', content, re.IGNORECASE):
            if os.path.isfile(match.group(1)):
                return match.group(1)
    except OSError:
        pass
    return found


class MediaError(Exception):
    """Raised when a media file cannot be probed or is unusable."""


def _as_float(value: Any) -> float | None:
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def _find_stream(data: dict, codec_type: str) -> dict | None:
    for stream in data.get("streams") or []:
        if not isinstance(stream, dict):
            continue
        if stream.get("codec_type") != codec_type:
            continue
        # Skip cover art / thumbnails when looking for the real video stream.
        if codec_type == "video" and stream.get("disposition", {}).get("attached_pic"):
            continue
        return stream
    return None


def probe_media(path: str) -> dict:
    """Return duration/dimensions/codec metadata for *path* via ffprobe.

    Uses a list of subprocess arguments (never ``shell=True``) so paths with
    spaces or shell metacharacters cannot be interpreted as commands.
    """
    if not isinstance(path, str) or not path:
        raise MediaError("A non-empty media path is required")
    if not os.path.isfile(path):
        raise MediaError(f"Media file not found: {path}")

    command = [
        _tool_path("ffprobe"),
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        path,
    ]
    try:
        completed = subprocess.run(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=FFPROBE_TIMEOUT,
            check=False,
        )
    except FileNotFoundError as exc:
        raise MediaError("ffprobe is not available on PATH") from exc
    except subprocess.TimeoutExpired as exc:
        raise MediaError(f"ffprobe timed out after {FFPROBE_TIMEOUT}s") from exc
    except OSError as exc:
        raise MediaError(f"Could not run ffprobe: {exc}") from exc

    if completed.returncode != 0:
        tail = (completed.stderr or "").strip()[-1000:]
        raise MediaError(f"ffprobe failed (exit {completed.returncode}): {tail}")

    try:
        data = json.loads(completed.stdout or "{}")
    except (ValueError, TypeError) as exc:
        raise MediaError("ffprobe returned invalid JSON") from exc
    if not isinstance(data, dict):
        raise MediaError("ffprobe returned an unexpected JSON document")

    fmt = data.get("format") or {}
    if not isinstance(fmt, dict):
        fmt = {}

    duration = _as_float(fmt.get("duration"))
    if duration is None or duration <= 0:
        # Some containers omit format duration but expose it per stream.
        durations = []
        for stream in data.get("streams") or []:
            if isinstance(stream, dict):
                candidate = _as_float(stream.get("duration"))
                if candidate is not None and candidate > 0:
                    durations.append(candidate)
        duration = max(durations) if durations else 0.0
    if duration <= 0:
        raise MediaError("Media has zero or unknown duration")

    video = _find_stream(data, "video")
    audio = _find_stream(data, "audio")

    def _positive_int(value: Any) -> int:
        number = _as_float(value)
        if number is None or number <= 0:
            return 0
        return int(number)

    width = _positive_int(video.get("width")) if video else 0
    height = _positive_int(video.get("height")) if video else 0

    size_bytes = _positive_int(fmt.get("size"))
    if not size_bytes:
        try:
            size_bytes = os.path.getsize(path)
        except OSError:
            size_bytes = 0

    return {
        "duration": float(duration),
        "width": width,
        "height": height,
        "video_codec": (video or {}).get("codec_name"),
        "audio_codec": (audio or {}).get("codec_name"),
        "has_audio": audio is not None,
        "format_name": str(fmt.get("format_name") or ""),
        "size_bytes": int(size_bytes),
    }
