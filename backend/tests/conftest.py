"""Shared pytest fixtures. Environment is configured before app import."""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

import pytest

_TMP = tempfile.mkdtemp(prefix="elvik-test-")
os.environ["ELVIK_DATABASE_URL"] = f"sqlite:///{Path(_TMP) / 'test.db'}"
os.environ["ELVIK_STORAGE_DIR"] = str(Path(_TMP) / "storage")
os.environ["ELVIK_SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["ELVIK_INPROCESS_WORKER"] = "false"
os.environ["ELVIK_ENVIRONMENT"] = "test"
os.environ["ELVIK_WHISPER_MODEL_SIZE"] = "tiny"

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.database import SessionLocal, init_db  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _init():
    init_db()
    return _TMP


@pytest.fixture(autouse=True)
def _no_rate_limit(monkeypatch):
    """API tests should not be throttled; the limiter is tested directly."""
    from app.security import rate_limiter

    monkeypatch.setattr(rate_limiter, "check", lambda *a, **k: None)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db():
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


@pytest.fixture
def auth_headers(client):
    email = f"owner-{uuid.uuid4().hex[:10]}@example.com"
    r = client.post("/api/auth/register", json={
        "email": email, "password": "strong-pass-123", "name": "Owner",
    })
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def second_user_headers(client):
    email = f"other-{uuid.uuid4().hex[:10]}@example.com"
    r = client.post("/api/auth/register", json={
        "email": email, "password": "strong-pass-456", "name": "Other",
    })
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def tiny_video(tmp_path):
    """A real 2-second video with a sine tone, made by FFmpeg."""
    path = tmp_path / "sample.mp4"
    from app.pipeline.media import _tool_path

    cp = subprocess.run([
        _tool_path("ffmpeg"), "-hide_banner", "-loglevel", "error", "-y",
        "-f", "lavfi", "-i", "testsrc=size=320x240:rate=15",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
        "-t", "2", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-shortest", str(path),
    ], capture_output=True, text=True)
    if cp.returncode != 0:
        pytest.skip(f"ffmpeg unavailable: {cp.stderr[-300:]}")
    return path
