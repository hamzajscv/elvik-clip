"""Project CRUD, ingestion and multi-tenant isolation tests."""
from __future__ import annotations

from pathlib import Path

from app.services import storage


def _create(client, headers, **overrides):
    payload = {
        "title": "Test project", "source_type": "upload", "rights_confirmed": True,
        "language": "auto", "clip_duration": 15, "clip_count": 2,
        "aspect_ratio": "original", "crop_mode": "center",
    }
    payload.update(overrides)
    return client.post("/api/projects", json=payload, headers=headers)


def test_create_requires_rights_confirmation(client, auth_headers):
    r = _create(client, auth_headers, rights_confirmed=False)
    assert r.status_code == 422
    assert "rights" in r.json()["detail"].lower()


def test_url_validation_blocks_ssrf_and_unsupported_platforms(client, auth_headers):
    bad_urls = [
        "http://127.0.0.1/video.mp4",
        "http://localhost/video.mp4",
        "http://192.168.1.10/video.mp4",
        "http://169.254.169.254/latest/meta-data",
        "file:///etc/passwd",
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "https://user:pass@example.com/video.mp4",
        "http://example.com:22/video.mp4",
    ]
    for url in bad_urls:
        r = _create(client, auth_headers, source_type="url", source_url=url)
        assert r.status_code == 422, f"{url} was accepted: {r.text}"


def test_upload_probe_and_isolation(client, auth_headers, second_user_headers, tiny_video):
    created = _create(client, auth_headers)
    assert created.status_code == 201, created.text
    pid = created.json()["id"]
    assert created.json()["has_source"] is False

    with tiny_video.open("rb") as f:
        up = client.post(f"/api/projects/{pid}/upload",
                         headers=auth_headers, files={"file": ("sample.mp4", f, "video/mp4")})
    assert up.status_code == 200, up.text
    body = up.json()
    assert body["has_source"] is True
    assert body["probe"]["has_audio"] is True
    assert 1.8 <= body["probe"]["duration"] <= 2.2
    assert body["storage_bytes"] > 0

    # source preview is protected and works for the owner
    assert client.get(f"/api/projects/{pid}/source", headers=auth_headers).status_code == 200

    # another account cannot see, upload to, preview, or delete this project
    for method, path in [
        ("get", f"/api/projects/{pid}"),
        ("get", f"/api/projects/{pid}/source"),
        ("get", f"/api/projects/{pid}/clips"),
        ("get", f"/api/projects/{pid}/jobs"),
    ]:
        assert getattr(client, method)(path, headers=second_user_headers).status_code == 404
    with tiny_video.open("rb") as f:
        assert client.post(f"/api/projects/{pid}/upload", headers=second_user_headers,
                           files={"file": ("x.mp4", f, "video/mp4")}).status_code == 404
    assert client.delete(f"/api/projects/{pid}", headers=second_user_headers).status_code == 404

    # invalid type is rejected
    r = client.post(f"/api/projects/{pid}/upload", headers=auth_headers,
                    files={"file": ("evil.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 422

    # process without a real source was already possible here; verify job creation
    started = client.post(f"/api/projects/{pid}/process", headers=auth_headers)
    assert started.status_code == 202, started.text
    assert client.delete(f"/api/projects/{pid}", headers=auth_headers).status_code == 204
    user_id = client.get("/api/auth/me", headers=auth_headers).json()["id"]
    assert not (storage.user_dir(user_id) / pid).exists()


def test_project_list_scoped_to_owner(client, auth_headers, second_user_headers):
    mine = _create(client, auth_headers)
    assert mine.status_code == 201
    mine_id = mine.json()["id"]
    assert any(p["id"] == mine_id for p in client.get("/api/projects", headers=auth_headers).json())
    assert all(p["id"] != mine_id for p in client.get("/api/projects", headers=second_user_headers).json())
