"""Deterministic FFmpeg rendering for clips, crops and burned subtitles.

Arabic subtitle note: libass does not perform full Arabic shaping/bidi on its
own. We request bottom-centre alignment and an Arabic-capable font via the
style, but correct shaping depends on the font and on libass' bidi support;
complex Arabic runs may still display with imperfect letter joining/order.
"""

from __future__ import annotations

import math
import os
import re
import subprocess
import tempfile
import time
from typing import Callable

from .media import _tool_path
from .subtitles import style_to_force_style

DEFAULT_TIMEOUT = 600
_TARGET_SIZES = {"9:16": (608, 1080), "1:1": (1080, 1080), "16:9": (1280, 720)}
_DEFAULT_STYLE = {
    "font_name": "Arial",
    "font_size": 24,
    "primary_color": "#FFFFFF",
    "outline_color": "#000000",
    "bold": 1,
    "alignment": 2,
    "outline": 2,
    "shadow": 1,
    "margin_v": 20,
}


class RenderError(Exception):
    """Raised when FFmpeg cannot render the requested clip."""


def _finite(value: object, default: float = 0.0) -> float:
    try:
        number = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def _escape_filter_arg(value: str) -> str:
    """Escape a filename for use inside a filtergraph argument."""
    result = str(value).replace("\\", "/")
    for char in ("'", ":", ",", "[", "]", ";", "*", "?"):
        result = result.replace(char, "\\" + char)
    return result


def _notify(callback: Callable[[dict], None] | None, payload: dict) -> None:
    if callback is None:
        return
    try:
        callback(payload)
    except Exception:
        pass


def _parse_out_time(line: str) -> float | None:
    if line.startswith("out_time_ms="):
        return _finite(line.split("=", 1)[1]) / 1_000_000.0
    if line.startswith("out_time="):
        match = re.match(r"(\d+):(\d\d):(\d\d(?:\.\d+)?)", line.split("=", 1)[1])
        if match:
            hours, minutes, seconds = match.groups()
            return int(hours) * 3600 + int(minutes) * 60 + _finite(seconds)
    return None


def _stderr_tail(handle) -> str:
    try:
        handle.seek(0)
        return handle.read()[-4000:].decode("utf-8", "replace").strip()
    except Exception:
        return ""


def render_clip(
    source_path: str,
    start: float,
    end: float,
    output_path: str,
    *,
    aspect: str = "original",
    crop_mode: str = "center",
    subtitle_path: str | None = None,
    subtitle_style: dict | None = None,
    volume: float = 1.0,
    mute: bool = False,
    fade_in: float = 0.0,
    fade_out: float = 0.0,
    burned_subtitles: bool = True,
    progress_callback: Callable[[dict], None] | None = None,
    crop_adjust: float | None = None,
) -> str:
    """Render ``[start, end]`` from *source_path* to *output_path* with FFmpeg.

    Only subprocess argument lists are used (never ``shell=True``). See the
    module docstring for the honest limitation of Arabic subtitle shaping.
    """
    if not isinstance(source_path, str) or not os.path.isfile(source_path):
        raise RenderError(f"Source file not found: {source_path}")
    if not isinstance(output_path, str) or not output_path:
        raise RenderError("A non-empty output path is required")

    clip_start = _finite(start, -1.0)
    clip_end = _finite(end, -1.0)
    if clip_start < 0 or clip_end <= clip_start:
        raise RenderError("start/end must satisfy 0 <= start < end")
    duration = clip_end - clip_start
    source = os.path.abspath(source_path)
    output = os.path.abspath(output_path)

    os.makedirs(os.path.dirname(output) or ".", exist_ok=True)

    target = _TARGET_SIZES.get(str(aspect).strip())
    mode = str(crop_mode).strip().lower()

    adjustment = 0.0
    if crop_adjust is not None:
        adjustment = min(1.0, max(-1.0, _finite(crop_adjust)))
    crop_x = "(in_w-out_w)/2" if adjustment == 0 else f"(in_w-out_w)*(0.5+{adjustment:.4f}/2)"

    simple_filters: list[str] = []
    complex_graph: str | None = None
    final_label = None
    if target:
        width, height = target
        if mode == "blurred":
            background = (
                f"scale={width}:{height}:force_original_aspect_ratio=increase,"
                f"crop={width}:{height}:x={crop_x}:y=(in_h-out_h)/2,gblur=sigma=20"
            )
            foreground = f"scale={width}:{height}:force_original_aspect_ratio=decrease"
            graph = (
                f"[0:v]split=2[bg][fg];"
                f"[bg]{background}[bgo];"
                f"[fg]{foreground}[fgo];"
                f"[bgo][fgo]overlay=(W-w)/2:(H-h)/2,format=yuv420p[vout]"
            )
            complex_graph = graph
            final_label = "vout"
        elif mode == "original":
            simple_filters.append(
                f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
                f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
            )
        else:  # centre crop (also the fallback for unknown modes)
            simple_filters.append(
                f"scale={width}:{height}:force_original_aspect_ratio=increase,"
                f"crop={width}:{height}:x={crop_x}:y=(in_h-out_h)/2"
            )

    # Subtitles are passed from the subtitle directory as a bare filename so
    # Windows drive colons never need filtergraph escaping.
    subtitle_cwd = None
    if burned_subtitles and subtitle_path and os.path.isfile(subtitle_path):
        subtitle_abs = os.path.abspath(subtitle_path)
        subtitle_cwd = os.path.dirname(subtitle_abs) or "."
        style = subtitle_style if subtitle_style is not None else _DEFAULT_STYLE
        force_style = style_to_force_style(style)
        sub_filter = f"subtitles={_escape_filter_arg(os.path.basename(subtitle_abs))}"
        if force_style:
            sub_filter += ":force_style='" + force_style.replace("'", "\\'") + "'"
        if complex_graph is not None:
            complex_graph += f";[{final_label}]{sub_filter}[vout_sub]"
            final_label = "vout_sub"
        else:
            simple_filters.append(sub_filter)

    audio_filters: list[str] = []
    level = _finite(volume, 1.0)
    if level < 0:
        raise RenderError("volume must be >= 0")
    if mute:
        audio_filters.append("volume=0")
    elif abs(level - 1.0) > 1e-6:
        audio_filters.append(f"volume={level:.4f}")
    fade_in_seconds = _finite(fade_in)
    fade_out_seconds = _finite(fade_out)
    if fade_in_seconds < 0 or fade_out_seconds < 0:
        raise RenderError("fade_in/fade_out must be >= 0")
    if fade_in_seconds > 0:
        audio_filters.append(f"afade=t=in:st=0:d={min(fade_in_seconds, duration):.3f}")
    if fade_out_seconds > 0:
        fade_length = min(fade_out_seconds, duration)
        audio_filters.append(
            f"afade=t=out:st={max(0.0, duration - fade_length):.3f}:d={fade_length:.3f}"
        )

    command = [
        _tool_path("ffmpeg"),
        "-y",
        "-progress",
        "pipe:1",
        "-nostats",
        "-ss",
        f"{clip_start:.3f}",
        "-i",
        source,
        "-t",
        f"{duration:.3f}",
    ]
    if complex_graph is not None:
        command += [
            "-filter_complex",
            complex_graph,
            "-map",
            f"[{final_label}]",
            "-map",
            "0:a:0?",
        ]
    elif simple_filters:
        command += ["-vf", ",".join(simple_filters)]
    if audio_filters:
        command += ["-af", ",".join(audio_filters)]
    command += [
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-profile:v",
        "high",
        "-level",
        "4.0",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-avoid_negative_ts",
        "make_zero",
        "-movflags",
        "+faststart",
        output,
    ]

    _notify(progress_callback, {"stage": "rendering", "position": 0.0, "duration": duration})
    stderr_file = tempfile.TemporaryFile(mode="w+b")
    try:
        process = subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=stderr_file,
            cwd=subtitle_cwd,
        )
    except FileNotFoundError as exc:
        stderr_file.close()
        raise RenderError("ffmpeg is not available on PATH") from exc
    except OSError as exc:
        stderr_file.close()
        raise RenderError(f"Could not start ffmpeg: {exc}") from exc

    started = time.monotonic()
    try:
        assert process.stdout is not None
        for raw_line in process.stdout:
            if time.monotonic() - started > DEFAULT_TIMEOUT:
                process.kill()
                raise RenderError(f"ffmpeg timed out after {DEFAULT_TIMEOUT}s")
            line = raw_line.decode("utf-8", "replace").strip()
            position = _parse_out_time(line)
            if position is not None:
                _notify(
                    progress_callback,
                    {
                        "stage": "rendering",
                        "position": min(position, duration),
                        "duration": duration,
                    },
                )
        process.wait(timeout=max(1.0, DEFAULT_TIMEOUT - (time.monotonic() - started)))
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
        tail = _stderr_tail(stderr_file)
        stderr_file.close()
        raise RenderError(f"ffmpeg timed out after {DEFAULT_TIMEOUT}s: {tail}") from None
    except RenderError:
        process.wait()
        stderr_file.close()
        raise
    except OSError as exc:
        process.kill()
        process.wait()
        stderr_file.close()
        raise RenderError(f"Error while rendering: {exc}") from exc

    tail = _stderr_tail(stderr_file)
    stderr_file.close()
    if process.returncode != 0:
        raise RenderError(f"ffmpeg failed (exit {process.returncode}): {tail}")
    if not os.path.isfile(output) or os.path.getsize(output) == 0:
        raise RenderError("ffmpeg produced no output file")

    _notify(progress_callback, {"stage": "done", "position": duration, "duration": duration})
    return output
