import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.pipeline import MediaError, probe_media  # noqa: E402
from app.pipeline.media import _tool_path  # noqa: E402

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


def _make_video(path: Path, duration: float = 2.0) -> Path:
    command = [
        _tool_path("ffmpeg"),
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"testsrc=size=320x240:rate=25:duration={duration}",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:sample_rate=48000:duration={duration}",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        str(path),
    ]
    subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return path


def test_probe_media_returns_real_metadata(tmp_path):
    video = _make_video(tmp_path / "sample.mp4", duration=2.0)
    info = probe_media(str(video))

    assert set(info) == {
        "duration",
        "width",
        "height",
        "video_codec",
        "audio_codec",
        "has_audio",
        "format_name",
        "size_bytes",
    }
    assert 1.8 <= info["duration"] <= 2.2
    assert info["width"] == 320
    assert info["height"] == 240
    assert info["video_codec"] == "h264"
    assert info["audio_codec"] == "aac"
    assert info["has_audio"] is True
    assert isinstance(info["format_name"], str) and info["format_name"]
    assert info["size_bytes"] > 0


def test_probe_media_errors_on_missing_or_invalid_file(tmp_path):
    with pytest.raises(MediaError):
        probe_media(str(tmp_path / "nope.mp4"))

    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"this is not a media file")
    with pytest.raises(MediaError):
        probe_media(str(broken))
