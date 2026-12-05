"""Job lifecycle, queue concurrency, retry and cancellation tests."""
from __future__ import annotations

from app.models import Job
from app.services.jobs import enqueue, runner


def _draft(client, headers):
    r = client.post("/api/projects", json={
        "title": "Jobs", "source_type": "upload", "rights_confirmed": True,
        "language": "auto", "clip_duration": 15, "clip_count": 1,
        "aspect_ratio": "original", "crop_mode": "center",
    }, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_job_status_and_cancel(client, auth_headers, second_user_headers, tiny_video):
    pid = _draft(client, auth_headers)
    with tiny_video.open("rb") as f:
        assert client.post(f"/api/projects/{pid}/upload", headers=auth_headers,
                           files={"file": ("s.mp4", f, "video/mp4")}).status_code == 200
    started = client.post(f"/api/projects/{pid}/process", headers=auth_headers)
    assert started.status_code == 202
    job = started.json()
    assert job["status"] == "queued"
    assert job["stage"] == "queued"
    assert 0 <= job["progress"] <= 100

    assert client.get(f"/api/jobs/{job['id']}", headers=auth_headers).json()["status"] == "queued"
    assert client.get(f"/api/jobs/{job['id']}", headers=second_user_headers).status_code == 404
    cancelled = client.post(f"/api/jobs/{job['id']}/cancel", headers=auth_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert client.post(f"/api/jobs/{job['id']}/cancel", headers=auth_headers).status_code == 409

    retried = client.post(f"/api/projects/{pid}/retry", headers=auth_headers)
    assert retried.status_code == 202
    assert retried.json()["status"] == "queued"


def test_process_requires_source(client, auth_headers):
    pid = _draft(client, auth_headers)
    r = client.post(f"/api/projects/{pid}/process", headers=auth_headers)
    assert r.status_code == 422


def test_claim_respects_concurrency(client, auth_headers, db):
    pid = _draft(client, auth_headers)
    first = enqueue(db, pid)
    second = enqueue(db, pid)
    queued_ids = {j.id for j in db.query(Job).filter(Job.status == "queued").all()}
    assert first.id in queued_ids and second.id in queued_ids
    claimed = runner.claim_next(db)
    assert claimed is not None and claimed.id in queued_ids
    assert runner.claim_next(db) is None  # max_concurrent_jobs == 1
    db.get(Job, claimed.id).status = "succeeded"
    db.commit()
    assert runner.claim_next(db) is not None


def test_failure_retry_then_fail(client, auth_headers, db):
    pid = _draft(client, auth_headers)
    job = enqueue(db, pid)
    for expected in ("queued", "queued", "failed"):
        job.status = "running"
        db.commit()
        runner._fail(db, job, RuntimeError("boom"))
        assert job.status == expected
        assert job.attempts > 0
    from app.models import Project

    assert db.get(Project, pid).status == "failed"
    assert "boom" in (db.get(Project, pid).error or "")
