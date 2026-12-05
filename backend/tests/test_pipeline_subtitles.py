import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.pipeline import (  # noqa: E402
    build_srt_text,
    build_vtt_text,
    style_to_force_style,
    write_srt,
    write_vtt,
)

TRANSCRIPT = {
    "language": "en",
    "duration": 12.0,
    "segments": [
        {
            "start": 1.2,
            "end": 4.5,
            "text": "Hello world this is a test",
            "words": [
                {"word": "Hello", "start": 1.2, "end": 1.6, "probability": 0.95},
                {"word": "world", "start": 1.6, "end": 2.1, "probability": 0.92},
                {"word": "this", "start": 2.1, "end": 2.6, "probability": 0.9},
                {"word": "is", "start": 2.6, "end": 2.9, "probability": 0.9},
                {"word": "a", "start": 2.9, "end": 3.1, "probability": 0.8},
                {"word": "test", "start": 3.1, "end": 4.5, "probability": 0.94},
            ],
        },
        {"start": 6.0, "end": 9.0, "text": "Another cue here", "words": []},
    ],
}

SRT_STAMP = re.compile(r"^\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}$")
VTT_STAMP = re.compile(r"^\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}$")


def test_write_srt_split_and_timestamp_format(tmp_path):
    path = write_srt(TRANSCRIPT, str(tmp_path / "subs.srt"), max_chars=12, max_words=2)
    content = Path(path).read_text(encoding="utf-8")
    assert content.startswith("1\n00:00:01,200 --> ")
    stamps = [line for line in content.splitlines() if "-->" in line]
    assert len(stamps) > 1
    assert all(SRT_STAMP.match(line) for line in stamps)
    assert "Hello world" in content
    assert "00:00:06,000 --> 00:00:08,000" in content
    assert "00:00:08,000 --> 00:00:09,000" in content


def test_write_vtt_word_highlight_and_plain_mode(tmp_path):
    path = write_vtt(TRANSCRIPT, str(tmp_path / "subs.vtt"))
    content = Path(path).read_text(encoding="utf-8")
    assert content.startswith("WEBVTT")
    assert any(VTT_STAMP.match(line) for line in content.splitlines())
    assert "<00:00:01.200><c>Hello</c>" in content
    assert "<c>world</c>" in content

    plain = Path(write_vtt(TRANSCRIPT, str(tmp_path / "plain.vtt"), highlight_words=False)).read_text(encoding="utf-8")
    assert "<c>" not in plain
    assert "Hello world this is a test" in plain


def test_build_srt_text_matches_written_file(tmp_path):
    text = build_srt_text(TRANSCRIPT, max_chars=42, max_words=10)
    assert text.startswith("1\n00:00:01,200 --> 00:00:04,500\n")
    path = write_srt(TRANSCRIPT, str(tmp_path / "built.srt"))
    assert Path(path).read_text(encoding="utf-8") == text


def test_build_vtt_text_matches_written_file(tmp_path):
    text = build_vtt_text(TRANSCRIPT)
    assert text.startswith("WEBVTT\n")
    path = write_vtt(TRANSCRIPT, str(tmp_path / "built.vtt"))
    assert Path(path).read_text(encoding="utf-8") == text


def test_write_vtt_arabic_rtl(tmp_path):
    arabic = {
        "language": "ar",
        "duration": 5.0,
        "segments": [
            {
                "start": 0.0,
                "end": 2.0,
                "text": "هذه جملة اختبار",
                "words": [
                    {"word": "هذه", "start": 0.0, "end": 0.6, "probability": 0.9},
                    {"word": "جملة", "start": 0.6, "end": 1.3, "probability": 0.9},
                    {"word": "اختبار", "start": 1.3, "end": 2.0, "probability": 0.9},
                ],
            }
        ],
    }
    content = Path(write_vtt(arabic, str(tmp_path / "ar.vtt"))).read_text(encoding="utf-8")
    assert "direction: rtl" in content
    assert "<c>هذه</c>" in content and "<c>جملة</c>" in content and "<c>اختبار</c>" in content
    assert "<00:00:00.000><c>هذه</c>" in content


def test_style_to_force_style_color_conversion():
    style = {
        "font_name": "Arial",
        "font_size": 24,
        "primary_color": "#FF8000",
        "outline_color": "#0033CC",
        "bold": 1,
        "italic": 0,
        "alignment": 2,
        "outline": 2,
        "shadow": 1,
        "background": True,
        "margin_v": 18,
        "rtl": True,
        "not_a_real_key": 7,
    }
    result = style_to_force_style(style)
    assert "FontName=Arial" in result
    assert "FontSize=24" in result
    assert "PrimaryColour=&H0080FF&" in result
    assert "OutlineColour=&HCC3300&" in result
    assert "Bold=1" in result and "Italic=0" in result
    assert "Alignment=2" in result and "Outline=2" in result and "Shadow=1" in result
    assert "BorderStyle=3" in result and "BackColour=&HCC3300&" in result
    assert "MarginV=18" in result
    assert "not_a_real_key" not in result
