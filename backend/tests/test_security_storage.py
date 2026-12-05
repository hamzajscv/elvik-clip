"""Security primitives and storage isolation tests."""
from __future__ import annotations

import time
from pathlib import Path

import pytest
from fastapi import HTTPException

from app.config import settings
from app.security import InMemoryRateLimiter, create_access_token, decode_access_token
from app.services import storage
from app.services.url_ingest import URLIngestError, validate_url


def test_jwt_tokens():
    token = create_access_token("user-123")
    assert decode_access_token(token) == "user-123"
    assert decode_access_token(token + "tampered") is None
    assert decode_access_token("not-a-token") is None


def test_rate_limiter():
    limiter = InMemoryRateLimiter()
    for _ in range(3):
        limiter.check("test", "1.2.3.4", limit=3)
    with pytest.raises(HTTPException) as exc:
        limiter.check("test", "1.2.3.4", limit=3)
    assert exc.value.status_code == 429
    limiter.check("test", "5.6.7.8", limit=3)


def test_storage_traversal_blocked():
    assert storage.resolve_user_path("u1", "users/u1/project/file.mp4").name == "file.mp4"
    with pytest.raises(PermissionError):
        storage.resolve_user_path("u1", "users/u2/secret.mp4")
    with pytest.raises(PermissionError):
        storage.resolve_user_path("u1", "../escape.mp4")


def test_upload_validation():
    storage.validate_upload_path("movie.mp4", 1024)
    for name, size in [("x.exe", 10), ("x.mp4", 0), ("x.mp4", settings.max_upload_mb * 1024 * 1024 + 1)]:
        with pytest.raises(ValueError):
            storage.validate_upload_path(name, size)


def test_cleanup_removes_only_expired_temp_files(tmp_path):
    old = tmp_path / "tmp_old.wav"
    old.write_text("x")
    recent = tmp_path / "tmp_new.wav"
    recent.write_text("y")
    day = time.time() - 48 * 3600
    import os

    os.utime(old, (day, day))
    # Point storage root at our temp dir for this test via monkeypatched config.
    original = settings.storage_dir
    try:
        settings.storage_dir = str(tmp_path)
        result = storage.cleanup_expired(max_age_hours=24)
        assert not old.exists()
        assert recent.exists()
        assert result["temp"] == 1
    finally:
        settings.storage_dir = original


def test_url_ingest_rejects_private_and_odd_targets():
    for url in [
        "ftp://example.com/a.mp4", "http://[::1]/a.mp4", "http://10.0.0.5/a.mp4",
        "http://127.0.0.1:8080/a.mp4", "http://[fe80::1]/a.mp4",
        "http://example.com:1234/a.mp4", "https://youtu.be/abc",
    ]:
        with pytest.raises(URLIngestError):
            validate_url(url)
