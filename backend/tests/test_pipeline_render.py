import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.pipeline import probe_media, render_clip, write_srt  # noqa: E402
from app.pipeline.media import _tool_path  # noqa: E402

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


def _make_video(path: Path, duration: float = 3.0) -> Path:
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


@pytest.mark.parametrize(
    "aspect,crop_mode,expected_size",
    [
        ("original", "center", (320, 240)),
        ("9:16", "center", (608, 1080)),
        ("9:16", "blurred", (608, 1080)),
    ],
)
def test_render_clip_aspects(tmp_path, aspect, crop_mode, expected_size):
    source = _make_video(tmp_path / "source.mp4")
    output = tmp_path / f"clip_{aspect.replace(':', '_')}_{crop_mode}.mp4"
    progress = []
    result = render_clip(
        str(source),
        1.0,
        2.0,
        str(output),
        aspect=aspect,
        crop_mode=crop_mode,
        progress_callback=progress.append,
    )
    assert result == str(output)
    info = probe_media(result)
    assert 0.8 <= info["duration"] <= 1.2
    assert info["has_audio"]
    assert (info["width"], info["height"]) == expected_size
    assert info["video_codec"] == "h264"
    assert info["audio_codec"] == "aac"
    assert any(event.get("stage") == "rendering" for event in progress)


def test_render_clip_audio_filters_and_subtitles(tmp_path):
    source = _make_video(tmp_path / "source.mp4")
    transcript = {
        "language": "en",
        "duration": 3.0,
        "segments": [
            {
                "start": 0.0,
                "end": 1.0,
                "text": "Hello from the test clip",
                "words": [
                    {"word": "Hello", "start": 0.0, "end": 0.3, "probability": 0.9},
                    {"word": "from", "start": 0.3, "end": 0.5, "probability": 0.9},
                    {"word": "the", "start": 0.5, "end": 0.6, "probability": 0.9},
                    {"word": "test", "start": 0.6, "end": 0.8, "probability": 0.9},
                    {"word": "clip", "start": 0.8, "end": 1.0, "probability": 0.9},
                ],
            }
        ],
    }
    subtitle = write_srt(transcript, str(tmp_path / "captions.srt"))

    out_volume = tmp_path / "volume.mp4"
    render_clip(
        str(source),
        0.5,
        2.5,
        str(out_volume),
        volume=0.5,
        fade_in=0.2,
        fade_out=0.2,
        subtitle_path=subtitle,
        subtitle_style={"font_name": "Arial", "font_size": 22, "bold": 1},
    )
    assert 1.8 <= probe_media(str(out_volume))["duration"] <= 2.2

    out_muted = tmp_path / "muted.mp4"
    render_clip(str(source), 0.0, 1.0, str(out_muted), mute=True, burned_subtitles=False)
    info = probe_media(str(out_muted))
    assert info["has_audio"]
    assert 0.8 <= info["duration"] <= 1.2


def test_render_clip_rejects_bad_times(tmp_path):
    source = _make_video(tmp_path / "source.mp4")
    with pytest.raises(Exception):
        render_clip(str(source), 2.0, 1.0, str(tmp_path / "bad.mp4"))
