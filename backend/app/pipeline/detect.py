"""Deterministic, rules-based clip moment detection.

Everything here is pure Python: no model calls, no randomness, no fabricated
moments. Sentences already present in a transcript are scored and adjacent
sentences are combined on their existing boundaries.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

_TERMINATORS = frozenset(".!?؟?…")
_WORD_RE = re.compile(r"\w+(?:['’\-]\w+)?", re.UNICODE)


def _compile(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern, re.IGNORECASE | re.UNICODE)


_IMPORTANT_CUES = [
    (
        _compile(r"\b(most|best|greatest|biggest|only|first|never|always|key|secret|reason|because|crucial|essential|statistics?|research|studies|study|percent)\b|%"),
        9.0,
        "important-statement",
    ),
    (_compile(r"\b\d[\d.,]*\b"), 4.0, "number/statistic"),
    (
        _compile(r"(الأكثر|الأفضل|الأعظم|الأكبر|فقط|أول|أبدا|دائما|مفتاح|السر|سر|السبب|لأن|أهم|دراسة|أبحاث|إحصاء|إحصائية|نسبة)"),
        9.0,
        "important-statement",
    ),
    (_compile(r"[٠-٩٪]"), 3.0, "number/statistic"),
]

_CONTRAST_CUES = [
    (
        _compile(r"\b(but|however|actually|surprisingly|although|yet|instead|on the other hand)\b"),
        8.0,
        "surprise/contrast",
    ),
    (
        _compile(r"(لكن|مع ذلك|في الواقع|على الرغم|بدلا من ذلك|إلا أن)"),
        8.0,
        "surprise/contrast",
    ),
]

_EXPRESSIVE_CUES = [
    (
        _compile(r"\b(amazing|incredible|insane|shocking|crazy|huge|powerful|wild|unbelievable|remarkable|stunning)\b"),
        6.0,
        "expressive-language",
    ),
    (
        _compile(r"(مذهل|لا يصدق|رائع|خطير|قوي|مفاجأة|صدمة|عجيب|مدهش)"),
        6.0,
        "expressive-language",
    ),
]

_STOPWORDS = frozenset(
    """
    a an the and or but if then than that this these those is are was were be been being
    it its it's to of in on at for from with by as into about after before over under
    he she they them his her their you your we our i me my not no so very just really
    there here what which who whom why how when where can could should would will shall
    do does did done have has had having get gets got make makes made say says said
    one two three this that also more most some any all can't don't didn't won't
    في من على إلى عن مع هذا هذه ذلك تلك هو هي هم هي أنا نحن أنت كان كانت تكون كما
    أو و لكن ثم إذا لأن لذلك بين عند بعد قبل كل بعض ما لا نعم هناك هنا الذي التي
    """.split()
)

_LABEL_TEXT = {
    "important-statement": "important-statement cues",
    "number/statistic": "concrete numbers/statistics",
    "surprise/contrast": "a surprising contrast",
    "expressive-language": "expressive language",
    "question-opener": "a question that leads into an answer",
    "answer-to-question": "an answer to a question",
    "complete thought": "a complete, punctuated thought",
    "incomplete thought": "an unfinished thought",
    "concise statement": "a concise statement",
    "very short sentence": "very short sentences",
    "very long sentence": "overlong sentences",
    "preceded by a pause": "a noticeable pause before the point",
    "internal pause": "a noticeable pause inside the moment",
    "speaker confidence": "clear, confident speech",
}


def _finite(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def _words(text: str) -> list[str]:
    return [m.group(0) for m in _WORD_RE.finditer(text or "")]


def _split_sentences(text: str) -> list[str]:
    """Split on sentence punctuation, keeping the punctuation attached."""
    out: list[str] = []
    buffer: list[str] = []
    for index, char in enumerate(text or ""):
        buffer.append(char)
        if char not in _TERMINATORS:
            continue
        # Do not split decimal numbers such as 3.14.
        if char == ".":
            previous = text[index - 1] if index > 0 else ""
            following = text[index + 1] if index + 1 < len(text) else ""
            if previous.isdigit() and following.isdigit():
                continue
        sentence = "".join(buffer).strip()
        if sentence:
            out.append(sentence)
        buffer = []
    tail = "".join(buffer).strip()
    if tail:
        out.append(tail)
    return out


def _ends_terminal(text: str) -> bool:
    return bool(text) and text.rstrip()[-1] in _TERMINATORS


def _is_question(text: str) -> bool:
    return bool(text) and text.rstrip()[-1] in ("?", "؟", "?")


def _build_sentences(transcript: dict) -> list[dict]:
    segments = transcript.get("segments") or []
    duration = _finite(transcript.get("duration"))
    if duration <= 0 and segments:
        duration = max((_finite(s.get("end")) for s in segments if isinstance(s, dict)), default=0.0)

    sentences: list[dict] = []
    previous_end = 0.0
    for segment in segments:
        if not isinstance(segment, dict):
            continue
        text = str(segment.get("text") or "").strip()
        if not text:
            continue
        start = min(max(_finite(segment.get("start")), 0.0), duration) if duration else _finite(segment.get("start"))
        end = min(max(_finite(segment.get("end")), 0.0), duration) if duration else _finite(segment.get("end"))
        if end < start:
            start, end = end, start
        pieces = _split_sentences(text)
        if not pieces:
            continue
        weights = [max(1, len(_words(piece))) for piece in pieces]
        total = float(sum(weights))
        consumed = 0.0
        confidence_sum = 0.0
        confidence_count = 0
        for word in segment.get("words") or []:
            if isinstance(word, dict):
                probability = _finite(word.get("probability"), -1.0)
                if probability >= 0:
                    confidence_sum += probability
                    confidence_count += 1
        confidence = confidence_sum / confidence_count if confidence_count else None

        for piece, weight in zip(pieces, weights):
            piece_start = start + (consumed / total) * (end - start)
            consumed += weight
            piece_end = start + (consumed / total) * (end - start)
            signals: list[str] = []
            score = 0.0
            for cue_group in (_IMPORTANT_CUES, _CONTRAST_CUES, _EXPRESSIVE_CUES):
                for regex, weight_value, cue_label in cue_group:
                    if regex.search(piece):
                        score += weight_value
                        if cue_label not in signals:
                            signals.append(cue_label)
            if _ends_terminal(piece):
                score += 4.0
                signals.append("complete thought")
            else:
                score -= 4.0
                signals.append("incomplete thought")
            word_count = len(_words(piece))
            if word_count < 4:
                score -= 8.0
                signals.append("very short sentence")
            elif word_count > 35:
                score -= 6.0
                signals.append("very long sentence")
            elif 8 <= word_count <= 28:
                score += 3.0
                signals.append("concise statement")
            if confidence is not None and confidence >= 0.8:
                score += 2.0
                signals.append("speaker confidence")
            sentences.append(
                {
                    "start": piece_start,
                    "end": piece_end,
                    "text": piece,
                    "score": score,
                    "signals": signals,
                    "question": _is_question(piece),
                }
            )
        if sentences:
            gap = sentences[-1]["start"] - previous_end
            if previous_end > 0 and gap > 1.2:
                penalty = min(12.0, (gap - 1.2) * 4.0)
                sentences[-1]["score"] -= penalty
                sentences[-1]["signals"].append("preceded by a pause")
            previous_end = sentences[-1]["end"]

    # Question/answer adjacency: only forward-looking, never invented text.
    for index, sentence in enumerate(sentences):
        if sentence["question"]:
            sentence["score"] += 6.0
            if "question-opener" not in sentence["signals"]:
                sentence["signals"].append("question-opener")
            if index + 1 < len(sentences) and sentences[index + 1]["start"] - sentence["end"] <= 6.0:
                following = sentences[index + 1]
                following["score"] += 10.0
                if "answer-to-question" not in following["signals"]:
                    following["signals"].append("answer-to-question")
    return sentences


def _keywords(text: str) -> list[str]:
    counts = Counter(
        word.lower()
        for word in _words(text)
        if len(word) >= 3 and word.lower() not in _STOPWORDS and not word.isdigit()
    )
    return [word for word, _ in counts.most_common()]


def _title(group: list[dict], keywords: list[str]) -> str:
    words = [word for word in _words(group[0]["text"]) if word.lower() not in _STOPWORDS]
    if not words:
        words = _words(group[0]["text"])
    title = " ".join(words[:7]).strip()
    if not title and keywords:
        title = " ".join(keywords[:5])
    return title


def _description(group: list[dict]) -> str:
    text = " ".join(piece["text"].strip() for piece in group[:2]).strip()
    if len(text) > 180:
        text = text[:177].rstrip() + "…"
    return text


def _reason(group: list[dict]) -> str:
    counts: Counter[str] = Counter()
    for piece in group:
        for signal in piece["signals"]:
            counts[signal] += 1
    ordered = sorted(counts.items(), key=lambda item: (-item[1], list(_LABEL_TEXT).index(item[0]) if item[0] in _LABEL_TEXT else 999))
    parts = [_LABEL_TEXT.get(label, label) for label, _ in ordered[:3]]
    if not parts:
        return "Selected for sentence completeness and pacing."
    return "Scores highly for " + ", ".join(parts) + "."


def detect_clips(
    transcript: dict,
    target_duration: int = 30,
    count: int = 5,
    language: str | None = None,
) -> list[dict]:
    """Score sentence-level moments and return up to ``count`` non-overlapping clips."""
    if not isinstance(transcript, dict):
        return []
    sentences = _build_sentences(transcript)
    if not sentences or count <= 0 or target_duration <= 0:
        return []

    target = float(target_duration)
    max_duration = target * 1.15
    transcript_duration = _finite(transcript.get("duration"))
    if transcript_duration <= 0:
        transcript_duration = sentences[-1]["end"]

    candidates: list[dict] = []
    for i in range(len(sentences)):
        for j in range(i + 1, len(sentences) + 1):
            group = sentences[i:j]
            duration = group[-1]["end"] - group[0]["start"]
            if duration > max_duration + 1e-6:
                break
            if duration < 8.0:
                continue
            if duration <= 0:
                continue

            average = sum(piece["score"] for piece in group) / len(group)
            peak = max(piece["score"] for piece in group)
            score = 50.0 + average * 0.85 + peak * 0.35 + (len(group) - 1) * 3.0
            signal_count = sum(len(piece["signals"]) for piece in group)
            score += min(12.0, signal_count * 2.0)
            score -= abs(duration - target) / target * 10.0
            for previous, following in zip(group, group[1:]):
                gap = following["start"] - previous["end"]
                if gap > 1.2:
                    score -= min(8.0, (gap - 1.2) * 3.0)
            score = round(min(100.0, max(0.0, score)), 1)

            text = " ".join(piece["text"] for piece in group)
            keywords = _keywords(text)
            candidates.append(
                {
                    "start": round(min(max(group[0]["start"], 0.0), transcript_duration), 3),
                    "end": round(min(max(group[-1]["end"], 0.0), transcript_duration), 3),
                    "duration": round(duration, 3),
                    "title": _title(group, keywords),
                    "description": _description(group),
                    "topic": ", ".join(keywords[:3]),
                    "score": score,
                    "reason": _reason(group),
                }
            )

    candidates.sort(key=lambda item: (-item["score"], item["start"]))
    selected: list[dict] = []
    for candidate in candidates:
        overlaps = False
        for chosen in selected:
            intersection = max(
                0.0,
                min(candidate["end"], chosen["end"]) - max(candidate["start"], chosen["start"]),
            )
            shorter = min(candidate["duration"], chosen["duration"])
            if shorter > 0 and intersection / shorter > 0.25:
                overlaps = True
                break
        if not overlaps:
            selected.append(candidate)
        if len(selected) >= count:
            break

    selected.sort(key=lambda item: (-item["score"], item["start"]))
    return selected
