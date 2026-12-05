"""End-to-end acceptance test against a running ELVIK CLIP API.

Usage:
    python scripts/e2e_local.py --url http://127.0.0.1:8000 --video storage/test_assets/elvik_test.mp4

Creates a real account, uploads a permitted test video, processes it with the
real Whisper model, verifies transcription, clip detection, rendering, subtitle
downloads, and that the project can be reopened with its results intact.
"""
from __future__ import annotations

import argparse
import sys
import time
import uuid
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.pipeline.media import _tool_path, probe_media  # noqa: E402

import subprocess  # noqa: E402


def log(step: str, ok: bool, detail: str = "") -> None:
    print(f"[{'PASS' if ok else 'FAIL'}] {step}" + (f" — {detail}" if detail else ""), flush=True)
    if not ok:
        raise AssertionError(f"{step}: {detail}")


def wait_job(client: httpx.Client, headers: dict, job_id: str, timeout: int = 420) -> dict:
    deadline = time.monotonic() + timeout
    last = {}
    while time.monotonic() < deadline:
        r = client.get(f"/api/jobs/{job_id}", headers=headers)
        r.raise_for_status()
        last = r.json()
        if last["status"] in {"succeeded", "failed", "cancelled"}:
            return last
        print(f"       job {last['stage']}: {last['progress']}% — {last.get('message')}", flush=True)
        time.sleep(2)
    raise TimeoutError(f"Job {job_id} did not finish in {timeout}s: {last}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--video", default="storage/test_assets/elvik_test.mp4")
    args = ap.parse_args()
    video = Path(args.video)
    if not video.exists():
        print(f"Test video missing: {video}")
        return 2

    with httpx.Client(base_url=args.url, timeout=60.0) as c:
        health = c.get("/api/health")
        log("health endpoint", health.status_code == 200, str(health.json().get("status")))
        ready = c.get("/api/ready")
        log("readiness endpoint", ready.status_code == 200, str(ready.json().get("status")))

        email = f"e2e-{uuid.uuid4().hex[:10]}@example.com"
        reg = c.post("/api/auth/register", json={
            "email": email, "password": "e2e-strong-pass-123", "name": "E2E Tester",
        })
        log("account registration", reg.status_code == 201, email)
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        log("authenticated /me", c.get("/api/auth/me", headers=headers).status_code == 200)

        created = c.post("/api/projects", json={
            "title": "E2E speech test", "source_type": "upload", "rights_confirmed": True,
            "language": "auto", "clip_duration": 15, "clip_count": 3,
            "aspect_ratio": "original", "crop_mode": "center",
        }, headers=headers)
        log("project creation", created.status_code == 201)
        pid = created.json()["id"]

        with video.open("rb") as f:
            up = c.post(f"/api/projects/{pid}/upload", headers=headers,
                        files={"file": (video.name, f, "video/mp4")})
        log("video upload + ffprobe metadata", up.status_code == 200, str(up.json().get("probe", {}).get("duration")))

        proc = c.post(f"/api/projects/{pid}/process", headers=headers)
        log("processing job queued", proc.status_code == 202)
        job_id = proc.json()["id"]
        job = wait_job(c, headers, job_id)
        log("job completed with real processing", job["status"] == "succeeded",
            f"stage={job['stage']}, error={job.get('error')}")

        tr = c.get(f"/api/projects/{pid}/transcript", headers=headers)
        log("transcript endpoint", tr.status_code == 200)
        data = tr.json()["data"]
        text = data.get("text", "")
        log("real speech recognized", len(text.strip()) > 40, f"language={data.get('language')}, chars={len(text)}")
        log("word-level timestamps present",
            any(s.get("words") for s in data.get("segments", [])),
            f"segments={len(data.get('segments', []))}")
        print(f"       transcript: {text[:300]}", flush=True)

        clips = c.get(f"/api/projects/{pid}/clips", headers=headers).json()
        log("clips detected", len(clips) > 0, f"count={len(clips)}")
        for i, clip in enumerate(clips):
            log(f"clip {i + 1} schema", all(k in clip for k in (
                "start", "end", "duration", "title", "description", "topic", "score", "reason")),
                f"{clip['start']:.1f}-{clip['end']:.1f}s score={clip['score']:.1f} title={clip['title'][:40]}")
            assert 0 <= clip["start"] < clip["end"]

        cid = clips[0]["id"]
        out = Path("storage/test_assets") / f"downloaded_{cid[:8]}.mp4"
        dl = c.get(f"/api/clips/{cid}/download", headers=headers)
        log("clip download", dl.status_code == 200, f"bytes={len(dl.content)}")
        out.write_bytes(dl.content)
        meta = probe_media(str(out))
        log("downloaded clip is a real playable video",
            meta["has_audio"] and 0.5 < meta["duration"] <= 40,
            f"duration={meta['duration']:.2f}s {meta['width']}x{meta['height']}")

        srt = c.get(f"/api/clips/{cid}/subtitles/srt", headers=headers)
        vtt = c.get(f"/api/clips/{cid}/subtitles/vtt", headers=headers)
        log("SRT subtitle download", srt.status_code == 200 and "-->" in srt.text,
            f"chars={len(srt.text)}")
        log("VTT subtitle download", vtt.status_code == 200 and vtt.text.startswith("WEBVTT"),
            f"chars={len(vtt.text)}")

        # Reopen the project after all work: metadata and results must persist.
        again = c.get(f"/api/projects/{pid}", headers=headers).json()
        log("project reopened with persisted results",
            again["status"] == "completed" and again["clip_total"] == len(clips),
            f"status={again['status']}, clips={again['clip_total']}")
        jobs = c.get(f"/api/projects/{pid}/jobs", headers=headers).json()
        log("job history recorded", jobs and jobs[0]["status"] == "succeeded", f"jobs={len(jobs)}")

        # Editing + re-export must run real FFmpeg again.
        edit = c.patch(f"/api/clips/{cid}", headers=headers, json={
            "title": "Edited by E2E", "volume": 0.8, "fade_in": 0.3, "fade_out": 0.3,
        })
        log("clip edit accepted", edit.status_code == 200, edit.json().get("title"))
        re_render = c.post(f"/api/clips/{cid}/render", headers=headers, json={
            "include_subtitles": True, "burned_subtitles": True,
        })
        log("re-export job queued", re_render.status_code == 202)
        job2 = wait_job(c, headers, re_render.json()["id"])
        log("re-export completed", job2["status"] == "succeeded", str(job2.get("error")))
        final = c.get(f"/api/clips/{cid}", headers=headers).json()
        log("edited clip is ready", final["title"] == "Edited by E2E" and final["status"] == "ready")

    print("\nE2E RESULT: ALL CHECKS PASSED", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
