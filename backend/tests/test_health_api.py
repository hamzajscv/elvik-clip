"""Health and readiness endpoint tests."""
from __future__ import annotations


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["app"] == "ELVIK CLIP"


def test_ready_checks_real_dependencies(client):
    r = client.get("/api/ready")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ready"
    assert body["checks"]["database"]["ok"] is True
    assert body["checks"]["storage"]["ok"] is True
    assert body["checks"]["ffmpeg"]["ok"] is True
    assert body["limits"]["max_concurrent_jobs"] >= 1


def test_root_meta(client):
    r = client.get("/")
    assert r.status_code == 200
    assert r.json()["tagline"] == "Turn Long Videos Into Powerful Clips."
