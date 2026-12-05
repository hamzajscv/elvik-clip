import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.pipeline import transcribe_audio  # noqa: E402
from app.pipeline.media import _tool_path  # noqa: E402

pytestmark = [
    pytest.mark.skipif(
        not os.getenv("ELVIK_RUN_MODEL_TEST"),
        reason="downloads model; set ELVIK_RUN_MODEL_TEST=1 to enable",
    ),
    pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed"),
]


def _generated_audio(path: Path) -> Path:
    """Prefer synthesized speech when the ffmpeg build has flite; else a tone."""
    flite = [
        _tool_path("ffmpeg"),
        "-y",
        "-f",
        "lavfi",
        "-i",
        "flite=text='Hello world, this is a test of speech transcription.':voice=slt",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(path),
    ]
    attempt = subprocess.run(flite, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if attempt.returncode == 0 and path.exists() and path.stat().st_size > 0:
        return path
    tone = [
        _tool_path("ffmpeg"),
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=16000:duration=3",
        "-ac",
        "1",
        str(path),
    ]
    subprocess.run(tone, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return path


def test_tiny_model_transcribes_generated_audio(tmp_path):
    audio = _generated_audio(tmp_path / "speech.wav")
    events = []
    result = transcribe_audio(
        str(audio),
        language="en",
        model_size="tiny",
        device="cpu",
        progress_callback=events.append,
    )
    assert set(result) >= {"language", "language_probability", "duration", "segments", "text"}
    assert result["duration"] > 0
    assert isinstance(result["language"], str)
    assert isinstance(result["text"], str)
    assert isinstance(result["segments"], list)
    for segment in result["segments"]:
        assert 0.0 <= segment["start"] <= segment["end"] <= result["duration"] + 1e-3
        assert segment["text"].strip()
        for word in segment["words"]:
            assert set(word) == {"word", "start", "end", "probability"}
            assert 0.0 <= word["start"] <= word["end"] <= result["duration"] + 1e-3
    assert events
