"""Liveness and readiness probes with real dependency checks."""
from __future__ import annotations

import shutil
import time
from fastapi import APIRouter, Response
from sqlalchemy import text

from .. import __version__
from ..config import settings
from ..database import engine
from ..services import storage

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health():
    from ..services.jobs import runner

    return {
        "status": "ok",
        "app": settings.app_name,
        "version": __version__,
        "environment": settings.environment,
        "worker_running": bool(runner._thread and runner._thread.is_alive()),
    }


@router.get("/api/ready")
def ready(response: Response):
    checks: dict[str, dict] = {}
    healthy = True

    t0 = time.monotonic()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        checks["database"] = {"ok": True, "latency_ms": round((time.monotonic() - t0) * 1000, 2)}
    except Exception as exc:
        checks["database"] = {"ok": False, "error": str(exc)[:200]}
        healthy = False

    try:
        root = storage.storage_root()
        probe = root / ".ready_probe"
        probe.write_text("ok")
        probe.unlink(missing_ok=True)
        checks["storage"] = {"ok": True, "path_configured": True}
    except Exception as exc:
        checks["storage"] = {"ok": False, "error": str(exc)[:200]}
        healthy = False

    ffmpeg = shutil.which(settings.ffmpeg_path)
    ffprobe = shutil.which(settings.ffprobe_path)
    checks["ffmpeg"] = {"ok": bool(ffmpeg and ffprobe)}
    if not (ffmpeg and ffprobe):
        healthy = False

    response.status_code = 200 if healthy else 503
    return {
        "status": "ready" if healthy else "not_ready",
        "checks": checks,
        "limits": {
            "max_upload_mb": settings.max_upload_mb,
            "max_video_duration_seconds": settings.max_video_duration_seconds,
            "max_clips_per_project": settings.max_clips_per_project,
            "max_projects_per_user": settings.max_projects_per_user,
            "max_concurrent_jobs": settings.max_concurrent_jobs,
        },
    }
