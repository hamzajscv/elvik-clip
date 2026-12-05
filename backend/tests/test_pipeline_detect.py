import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.pipeline import detect_clips  # noqa: E402

TRANSCRIPT = {
    "language": "en",
    "duration": 35.0,
    "text": "",
    "segments": [
        {
            "start": 0.0,
            "end": 4.0,
            "text": "What is the key to better sleep? The answer is simple and surprising.",
            "words": [],
        },
        {
            "start": 5.0,
            "end": 9.0,
            "text": "Most experts say the first step is to keep a consistent schedule. Studies show this can improve sleep by 32 percent.",
            "words": [],
        },
        {
            "start": 10.0,
            "end": 14.0,
            "text": "But the real secret is light. Never use bright screens right before bed, because they can delay melatonin.",
            "words": [],
        },
        {
            "start": 15.0,
            "end": 19.0,
            "text": "However, one small change can help. Always choose dim light and you will fall asleep faster.",
            "words": [],
        },
        {
            "start": 30.0,
            "end": 34.0,
            "text": "In conclusion, sleep is amazing.",
            "words": [],
        },
    ],
}

SCHEMA = {"start", "end", "duration", "title", "description", "topic", "score", "reason"}


def test_detect_clips_schema_and_ranges():
    clips = detect_clips(TRANSCRIPT, target_duration=30, count=5)
    assert clips, "expected at least one viable moment"
    for clip in clips:
        assert set(clip) == SCHEMA
        assert 0.0 <= clip["start"] < clip["end"] <= TRANSCRIPT["duration"]
        assert abs(clip["duration"] - (clip["end"] - clip["start"])) < 0.01
        assert clip["duration"] >= 8.0
        assert 0.0 <= clip["score"] <= 100.0
        assert clip["title"].strip()
        assert clip["description"].strip()
        assert isinstance(clip["reason"], str) and clip["reason"].strip()
    assert clips == sorted(clips, key=lambda c: (-c["score"], c["start"]))


def test_detect_clips_no_overlaps():
    clips = detect_clips(TRANSCRIPT, target_duration=20, count=5)
    for i, first in enumerate(clips):
        for second in clips[i + 1 :]:
            overlap = max(0.0, min(first["end"], second["end"]) - max(first["start"], second["start"]))
            shorter = min(first["duration"], second["duration"])
            assert overlap / shorter <= 0.25 + 1e-6


def test_detect_clips_empty_and_deterministic():
    assert detect_clips({"duration": 0.0, "segments": []}) == []
    assert detect_clips({"duration": 10, "segments": [{"start": 0, "end": 2, "text": "hi"}]}) == []
    first = detect_clips(TRANSCRIPT, target_duration=30, count=3)
    second = detect_clips(TRANSCRIPT, target_duration=30, count=3)
    assert first == second
    assert len(first) <= 3
