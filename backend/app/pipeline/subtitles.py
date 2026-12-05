"""SRT / WebVTT subtitle writers and ASS force_style helpers."""

from __future__ import annotations

import math
import os
import re
from typing import Any

_WORD_RE = re.compile(r"\w+(?:['’\-]\w+)?", re.UNICODE)


def _finite(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def _transcript_duration(transcript: dict) -> float:
    duration = _finite(transcript.get("duration"))
    if duration > 0:
        return duration
    last = 0.0
    for segment in transcript.get("segments") or []:
        if isinstance(segment, dict):
            last = max(last, _finite(segment.get("end")))
    return last


def _clean_word(value: Any) -> str:
    return str(value or "").strip()


def _cue_words(segment: dict, duration: float) -> list[dict]:
    """Use real word timings when available; otherwise spread words evenly."""
    words: list[dict] = []
    for word in segment.get("words") or []:
        if not isinstance(word, dict):
            continue
        text = _clean_word(word.get("word"))
        if not text:
            continue
        start = min(max(_finite(word.get("start")), 0.0), duration) if duration else _finite(word.get("start"))
        end = min(max(_finite(word.get("end")), 0.0), duration) if duration else _finite(word.get("end"))
        if end < start:
            start, end = end, start
        words.append({"word": text, "start": start, "end": end})

    if not words:
        text = str(segment.get("text") or "")
        tokens = [m.group(0) for m in _WORD_RE.finditer(text)]
        if not tokens:
            return []
        start = min(max(_finite(segment.get("start")), 0.0), duration) if duration else _finite(segment.get("start"))
        end = min(max(_finite(segment.get("end")), 0.0), duration) if duration else _finite(segment.get("end"))
        if end < start:
            start, end = end, start
        step = (end - start) / len(tokens)
        words = [
            {"word": token, "start": start + index * step, "end": start + (index + 1) * step}
            for index, token in enumerate(tokens)
        ]
    return words


def _time_srt(seconds: float) -> str:
    milliseconds = max(0, int(round(_finite(seconds) * 1000)))
    hours, milliseconds = divmod(milliseconds, 3_600_000)
    minutes, milliseconds = divmod(milliseconds, 60_000)
    secs, millis = divmod(milliseconds, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def _time_vtt(seconds: float) -> str:
    return _time_srt(seconds).replace(",", ".")


def _split_cues(words: list[dict], max_chars: int, max_words: int) -> list[list[dict]]:
    cues: list[list[dict]] = []
    current: list[dict] = []
    for word in words:
        candidate = " ".join(item["word"] for item in current + [word])
        if current and (len(candidate) > max_chars or len(current) >= max_words):
            cues.append(current)
            current = []
        current.append(word)
    if current:
        cues.append(current)
    return cues


def build_srt_text(
    transcript: dict,
    max_chars: int = 42,
    max_words: int = 10,
) -> str:
    """Return a complete SRT document as a string with readable word-based cues."""
    if not isinstance(transcript, dict):
        raise ValueError("transcript must be a dict")
    max_chars = max(1, int(max_chars))
    max_words = max(1, int(max_words))
    duration = _transcript_duration(transcript)

    blocks: list[str] = []
    index = 1
    for segment in transcript.get("segments") or []:
        if not isinstance(segment, dict):
            continue
        words = _cue_words(segment, duration)
        if not words:
            continue
        for cue in _split_cues(words, max_chars, max_words):
            start = min(word["start"] for word in cue)
            end = max(word["end"] for word in cue)
            text = " ".join(word["word"] for word in cue)
            blocks.append(f"{index}\n{_time_srt(start)} --> {_time_srt(end)}\n{text}\n")
            index += 1

    return "\n".join(blocks)


def write_srt(
    transcript: dict,
    path: str,
    max_chars: int = 42,
    max_words: int = 10,
) -> str:
    """Write readable SRT cues and return the written path."""
    text = build_srt_text(transcript, max_chars=max_chars, max_words=max_words)
    output = os.fspath(path)
    parent = os.path.dirname(os.path.abspath(output))
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(output, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    return output


def build_vtt_text(transcript: dict, highlight_words: bool = True) -> str:
    """Return a complete WebVTT document as a string.

    Includes the WEBVTT header, an optional RTL ``STYLE`` block for Arabic,
    and timestamped word highlight spans when ``highlight_words`` is true.
    """
    if not isinstance(transcript, dict):
        raise ValueError("transcript must be a dict")
    duration = _transcript_duration(transcript)
    language = str(transcript.get("language") or "").strip().lower()

    lines = ["WEBVTT", ""]
    if language == "ar" or language.startswith("ar-"):
        lines.extend(
            [
                "STYLE",
                "::cue {",
                "  direction: rtl;",
                "  align: middle;",
                "  line: 90%;",
                "}",
                "",
            ]
        )

    for segment in transcript.get("segments") or []:
        if not isinstance(segment, dict):
            continue
        words = _cue_words(segment, duration)
        if not words:
            continue
        start = min(word["start"] for word in words)
        end = max(word["end"] for word in words)
        lines.append(f"{_time_vtt(start)} --> {_time_vtt(end)}")
        if highlight_words:
            lines.append(
                " ".join(
                    f"<{_time_vtt(word['start'])}><c>{word['word']}</c>" for word in words
                )
            )
        else:
            lines.append(" ".join(word["word"] for word in words))
        lines.append("")

    return "\n".join(lines) + ("\n" if len(lines) > 1 else "")


def write_vtt(
    transcript: dict,
    path: str,
    highlight_words: bool = True,
) -> str:
    """Write WebVTT with optional RTL styling and timestamped word spans."""
    text = build_vtt_text(transcript, highlight_words=highlight_words)
    output = os.fspath(path)
    parent = os.path.dirname(os.path.abspath(output))
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(output, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    return output


def _ass_color(value: Any) -> str | None:
    text = str(value or "").strip().lstrip("#&H")
    if len(text) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", text):
        return None
    red, green, blue = text[0:2], text[2:4], text[4:6]
    return f"&H{blue}{green}{red}&".upper()


def _flag(value: Any) -> int:
    if isinstance(value, bool):
        return 1 if value else 0
    try:
        return 1 if int(value) != 0 else 0
    except (TypeError, ValueError):
        return 0


def _number(value: Any) -> str | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return str(int(number)) if number.is_integer() else str(number)


def style_to_force_style(style: dict) -> str:
    """Translate a small style dict into an ASS ``force_style`` string.

    Supported keys: font_name, font_size, primary_color, outline_color, bold,
    italic, alignment, outline, shadow, background, margin_v, rtl. Unknown
    keys are ignored. Colours accept ``#RRGGBB`` and are converted to ASS
    ``&HBBGGRR&`` order.
    """
    if not isinstance(style, dict):
        return ""
    result: dict[str, str] = {}

    font_name = style.get("font_name")
    if font_name:
        result["FontName"] = str(font_name)
    font_size = _number(style.get("font_size"))
    if font_size is not None:
        result["FontSize"] = font_size

    primary = _ass_color(style.get("primary_color"))
    if primary:
        result["PrimaryColour"] = primary
    outline_colour = _ass_color(style.get("outline_color"))
    if outline_colour:
        result["OutlineColour"] = outline_colour

    for key, ass_key in (("bold", "Bold"), ("italic", "Italic")):
        if key in style:
            result[ass_key] = str(_flag(style[key]))
    alignment = _number(style.get("alignment"))
    if alignment is not None:
        result["Alignment"] = alignment
    outline = _number(style.get("outline"))
    if outline is not None:
        result["Outline"] = outline
    shadow = _number(style.get("shadow"))
    if shadow is not None:
        result["Shadow"] = shadow

    if _flag(style.get("background")):
        result["BorderStyle"] = "3"
        result["BackColour"] = outline_colour or _ass_color("#000000") or "&H000000&"
    margin_v = _number(style.get("margin_v"))
    if margin_v is not None:
        result["MarginV"] = margin_v
    if _flag(style.get("rtl")):
        # Bottom-centre alignment is the safest placement for RTL subtitles.
        result["Alignment"] = "2"

    return ",".join(f"{key}={value}" for key, value in result.items())
