"""Database-backed job queue and processing worker.

The worker is a plain Python loop that can run inside the API process for local
development (ELVIK_INPROCESS_WORKER=true) or as a separate process/container via
`python -m app.worker`. Stages are persisted on every transition so the UI shows
real server-side progress, never a simulated percentage.
"""
from __future__ import annotations

import json
import logging
import subprocess
import threading
import time
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..models import Clip, Job, Project, Transcript, now, uid
from . import storage
from .url_ingest import download_to_file

log = logging.getLogger("elvik.jobs")

TERMINAL = {"succeeded", "failed", "cancelled"}
DEFAULT_STYLE: dict[str, Any] = {
    "font_name": "Arial", "font_size": 22, "primary_color": "#FFFFFF",
    "outline_color": "#000000", "back_color": "#000000", "bold": False,
    "italic": False, "alignment": 2, "outline": 2, "shadow": 0,
    "background": False, "margin_v": 24, "rtl": False,
}


class Cancelled(Exception):
    pass


class JobRunner:
    def __init__(self) -> None:
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    # ------------------------------------------------------------------ lifecycle
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="elvik-worker", daemon=True)
        self._thread.start()
        log.info("In-process job worker started")

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)

    def _loop(self) -> None:
        self.run_forever()

    def run_forever(self) -> None:
        """Blocking loop used by the standalone worker process."""
        log.info("Job worker loop started (max concurrency: %d)", settings.max_concurrent_jobs)
        while not self._stop.is_set():
            try:
                worked = self.run_once()
            except Exception:  # keep the worker alive no matter what
                log.exception("Worker loop error")
                worked = False
            if not worked:
                self._stop.wait(settings.job_poll_interval_seconds)

    # ---------------------------------------------------------------------- queue
    def recover_stale(self, db: Session) -> None:
        cutoff = now() - timedelta(seconds=settings.job_claim_stale_seconds)
        stale = db.scalars(
            select(Job).where(Job.status == "running", Job.updated_at < cutoff)
        ).all()
        for job in stale:
            job.status = "queued"
            job.stage = "recovered"
            job.message = "Recovered after worker interruption"
            job.updated_at = now()
        if stale:
            db.commit()
            log.warning("Recovered %d stale jobs", len(stale))

    def claim_next(self, db: Session) -> Job | None:
        self.recover_stale(db)
        count = db.query(Job).filter(Job.status == "running").count()
        if count >= settings.max_concurrent_jobs:
            return None
        job = db.scalar(
            select(Job).where(Job.status == "queued").order_by(Job.created_at).limit(1)
        )
        if not job:
            return None
        claimed = db.execute(
            update(Job)
            .where(Job.id == job.id, Job.status == "queued")
            .values(status="running", stage="claiming", progress=1, updated_at=now())
        )
        db.commit()
        if claimed.rowcount != 1:
            return None
        db.refresh(job)
        return job

    def run_once(self) -> bool:
        db = SessionLocal()
        try:
            job = self.claim_next(db)
            if not job:
                return False
            started = time.monotonic()
            try:
                self._dispatch(db, job)
            except Cancelled:
                job.status = "cancelled"
                job.stage = "cancelled"
                job.message = "Cancelled by user"
                job.finished_at = now()
                db.commit()
                log.info("Job %s cancelled", job.id)
            except Exception as exc:
                self._fail(db, job, exc)
            else:
                job.status = "succeeded"
                job.stage = "completed"
                job.progress = 100
                job.message = "Done"
                job.finished_at = now()
                job.error = None
                db.commit()
                log.info("Job %s completed in %.1fs", job.id, time.monotonic() - started)
            return True
        finally:
            db.close()

    def _fail(self, db: Session, job: Job, exc: Exception) -> None:
        detail = f"{type(exc).__name__}: {exc}"
        log.error("Job %s failed: %s\n%s", job.id, detail, traceback.format_exc(limit=6))
        job.error = detail[:2000]
        job.attempts += 1
        job.updated_at = now()
        if job.attempts < settings.job_max_attempts:
            job.status = "queued"
            job.stage = "retry_pending"
            job.message = f"Retrying after error ({job.attempts}/{settings.job_max_attempts})"
            db.commit()
        else:
            job.status = "failed"
            job.finished_at = now()
            project = db.get(Project, job.project_id)
            if project and job.kind == "process":
                project.status = "failed"
                project.error = detail[:2000]
            if project and job.kind == "render":
                payload = job.payload or {}
                clip = db.get(Clip, payload.get("clip_id", ""))
                if clip:
                    clip.status = "failed"
                    clip.error = detail[:2000]
            db.commit()

    # ------------------------------------------------------------------- progress
    @staticmethod
    def progress(db: Session, job: Job, stage: str, value: int, message: str | None = None) -> None:
        fresh = db.get(Job, job.id)
        if fresh is None or fresh.status == "cancelled":
            raise Cancelled()
        fresh.stage = stage
        fresh.progress = max(0, min(100, int(value)))
        fresh.message = message or stage.replace("_", " ").capitalize()
        fresh.updated_at = now()
        db.commit()

    def check_cancel(self, db: Session, job: Job) -> None:
        fresh = db.get(Job, job.id)
        if fresh is None or fresh.status == "cancelled":
            raise Cancelled()

    # ------------------------------------------------------------------ dispatch
    def _dispatch(self, db: Session, job: Job) -> None:
        if job.kind == "render":
            self._render_job(db, job)
        else:
            self._process_job(db, job)

    # --------------------------------------------------------------- process job
    def _process_job(self, db: Session, job: Job) -> None:
        project = db.get(Project, job.project_id)
        if not project:
            raise RuntimeError("Project no longer exists")
        work_dir = storage.project_dir(project.user_id, project.id)
        from ..pipeline import detect_clips, probe_media, transcribe_audio  # lazy: ML import is heavy
        from ..pipeline.media import _tool_path  # resolves Windows .cmd shims

        # 1. Source acquisition ------------------------------------------------
        self.progress(db, job, "preparing_source", 5, "Preparing video source")
        source = storage.resolve_user_path(project.user_id, project.source_path) if project.source_path else None
        if source is None or not source.exists():
            if project.source_type != "url" or not project.source_url:
                raise RuntimeError("Video source is missing — please upload the file again")
            from .url_ingest import URLIngestError, validate_url

            safe_url = validate_url(project.source_url)
            filename = storage.new_source_filename(".mp4")
            target = work_dir / filename
            info = download_to_file(safe_url, target)
            project.source_path = storage.relative_path(project.user_id, project.id, filename)
            project.probe = {**(project.probe or {}), "download": info}
            db.commit()
            source = target
        self.check_cancel(db, job)

        # 2. Probe --------------------------------------------------------------
        self.progress(db, job, "inspecting_video", 12, "Inspecting video metadata")
        meta = probe_media(str(source))
        if meta["duration"] <= 0:
            raise RuntimeError("Video duration could not be determined")
        if meta["duration"] > settings.max_video_duration_seconds:
            raise RuntimeError(
                f"Video is too long for the free tier ({meta['duration']:.0f}s > "
                f"{settings.max_video_duration_seconds}s)"
            )
        if not meta.get("has_audio"):
            raise RuntimeError("This video has no audio stream; speech-based clipping requires audio")
        project.probe = {**(project.probe or {}), **meta}
        project.storage_bytes = storage.file_size(source)
        db.commit()

        # 3. Audio extraction ---------------------------------------------------
        self.progress(db, job, "extracting_audio", 20, "Extracting audio for transcription")
        audio_path = work_dir / storage.new_temp_filename(".wav")
        extract = [
            _tool_path(settings.ffmpeg_path), "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(source), "-vn", "-ac", "1", "-ar", "16000",
            "-c:a", "pcm_s16le", "-f", "wav", str(audio_path),
        ]
        cp = subprocess.run(extract, capture_output=True, text=True, timeout=settings.job_timeout_seconds)
        if cp.returncode != 0 or not audio_path.exists():
            raise RuntimeError(f"Audio extraction failed: {cp.stderr[-800:]}")
        self.check_cancel(db, job)

        # 4. Transcription (reused across retries) -----------------------------
        transcript_row = db.scalar(
            select(Transcript).where(Transcript.project_id == project.id)
        )
        if transcript_row is None:
            self.progress(db, job, "transcribing", 30, "Transcribing speech (local Whisper model)")
            model_size = settings.whisper_model_size

            def on_progress(info: dict) -> None:
                dur = float(info.get("duration") or meta["duration"] or 1)
                pos = float(info.get("position") or 0)
                frac = min(0.95, pos / dur) if dur else 0
                try:
                    self.progress(
                        db, job, "transcribing", 30 + int(frac * 40),
                        f"Transcribing speech — {int(pos)}s / {int(dur)}s",
                    )
                except Cancelled:
                    raise

            result = transcribe_audio(
                str(audio_path),
                language=None if project.language == "auto" else project.language,
                model_size=model_size,
                device=settings.whisper_device,
                progress_callback=on_progress,
            )
            if not result.get("segments"):
                raise RuntimeError("No speech was detected in this video")
            transcript_row = Transcript(
                id=uid(), project_id=project.id,
                language=result.get("language"), language_probability=result.get("language_probability"),
                duration=result.get("duration"), data=result,
            )
            db.add(transcript_row)
            db.commit()
        else:
            self.progress(db, job, "transcribing", 70, "Using saved transcription")
        self.check_cancel(db, job)

        # 5. Clip detection -----------------------------------------------------
        self.progress(db, job, "detecting_clips", 72, "Scoring moments and selecting clips")
        candidates = detect_clips(
            transcript_row.data,
            target_duration=project.clip_duration,
            count=project.clip_count,
            language=transcript_row.language,
        )
        if not candidates:
            raise RuntimeError("No complete, meaningful moments were found in the transcription")
        existing = db.query(Clip).filter(Clip.project_id == project.id).count()
        if existing == 0:
            for i, c in enumerate(candidates[: settings.max_clips_per_project]):
                db.add(Clip(
                    id=uid(), project_id=project.id,
                    title=str(c.get("title") or f"Clip {i + 1}")[:255],
                    description=c.get("description"), topic=c.get("topic"),
                    score=float(c.get("score") or 0), reason=c.get("reason"),
                    start=round(float(c["start"]), 3), end=round(float(c["end"]), 3),
                    duration=round(float(c["end"]) - float(c["start"]), 3),
                    status="pending", subtitle_style=dict(DEFAULT_STYLE),
                    aspect_ratio=project.aspect_ratio,
                ))
            db.commit()
        self.check_cancel(db, job)

        # 6. Rendering ----------------------------------------------------------
        from ..pipeline import render_clip
        from .subtitles import build_clip_srt

        clips = db.scalars(
            select(Clip).where(Clip.project_id == project.id).order_by(Clip.score.desc())
        ).all()
        total = max(1, len(clips))
        for idx, clip in enumerate(clips):
            self.check_cancel(db, job)
            if clip.status == "ready" and clip.file_path and (work_dir / Path(clip.file_path).name).exists():
                continue
            self.progress(
                db, job, "rendering", 75 + int(20 * idx / total),
                f"Rendering clip {idx + 1} of {total}",
            )
            clip.status = "rendering"
            db.commit()
            srt_path = build_clip_srt(
                transcript_row.data, clip, work_dir, project.language
            )
            output = work_dir / storage.new_clip_filename(idx)
            style = clip.subtitle_style or dict(DEFAULT_STYLE)
            rtl = bool(style.get("rtl")) or (transcript_row.language or "").startswith("ar")
            style = {**style, "rtl": rtl}
            render_clip(
                str(source), clip.start, clip.end, str(output),
                aspect=clip.aspect_ratio or project.aspect_ratio,
                crop_mode=project.crop_mode,
                subtitle_path=str(srt_path) if srt_path else None,
                subtitle_style=style,
                volume=clip.volume, mute=clip.mute,
                fade_in=clip.fade_in, fade_out=clip.fade_out,
                burned_subtitles=True,
            )
            if clip.file_path:
                old = work_dir / Path(clip.file_path).name
                if old.exists() and old != output:
                    old.unlink(missing_ok=True)
            clip.file_path = storage.relative_path(project.user_id, project.id, output.name)
            clip.status = "ready"
            clip.error = None
            project.storage_bytes += storage.file_size(output)
            db.commit()

        # 7. Cleanup + finalize -------------------------------------------------
        audio_path.unlink(missing_ok=True)
        for p in work_dir.glob("*.srt"):
            p.unlink(missing_ok=True)
        project.status = "completed"
        project.error = None
        project.updated_at = now()
        self.progress(db, job, "finalizing", 99, "Finalizing project")
        db.commit()

    # ---------------------------------------------------------------- render job
    def _render_job(self, db: Session, job: Job) -> None:
        from ..pipeline import render_clip
        from .subtitles import build_clip_srt

        payload = job.payload or {}
        clip = db.get(Clip, payload.get("clip_id", ""))
        if not clip:
            raise RuntimeError("Clip no longer exists")
        project = db.get(Project, clip.project_id)
        if not project or not project.source_path:
            raise RuntimeError("Project source is missing")
        source = storage.resolve_user_path(project.user_id, project.source_path)
        work_dir = storage.project_dir(project.user_id, project.id)
        self.progress(db, job, "preparing", 10, "Preparing export")
        transcript_row = db.scalar(select(Transcript).where(Transcript.project_id == project.id))
        srt_path = build_clip_srt(
            transcript_row.data if transcript_row else {"segments": []},
            clip, work_dir, project.language,
        )
        style = dict(clip.subtitle_style or DEFAULT_STYLE)
        if (transcript_row and (transcript_row.language or "").startswith("ar")):
            style["rtl"] = True
        output = work_dir / storage.new_clip_filename(payload.get("index", 0))
        self.progress(db, job, "rendering", 45, "Rendering edited clip")
        render_clip(
            str(source), clip.start, clip.end, str(output),
            aspect=clip.aspect_ratio or project.aspect_ratio,
            crop_mode=payload.get("crop_mode", project.crop_mode),
            crop_adjust=clip.crop_adjust,
            subtitle_path=str(srt_path) if srt_path and payload.get("include_subtitles", True) else None,
            subtitle_style=style,
            volume=clip.volume, mute=clip.mute,
            fade_in=clip.fade_in, fade_out=clip.fade_out,
            burned_subtitles=bool(payload.get("burned_subtitles", True)),
        )
        old_path = clip.file_path
        self.progress(db, job, "finalizing", 90, "Saving export")
        clip.file_path = storage.relative_path(project.user_id, project.id, output.name)
        clip.status = "ready"
        clip.error = None
        db.commit()
        if old_path:
            old = work_dir / Path(old_path).name
            if old.exists() and old != output:
                old.unlink(missing_ok=True)
        if srt_path:
            srt_path.unlink(missing_ok=True)


runner = JobRunner()


def enqueue(db: Session, project_id: str, kind: str = "process", payload: dict | None = None) -> Job:
    job = Job(
        id=uid(), project_id=project_id, kind=kind, status="queued", stage="queued",
        progress=0, message="Waiting in queue", attempts=0,
        max_attempts=settings.job_max_attempts, payload=payload,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def cancel_job(db: Session, job: Job) -> bool:
    if job.status in TERMINAL:
        return False
    job.status = "cancelled"
    job.stage = "cancelled"
    job.message = "Cancelled by user"
    job.finished_at = now()
    db.commit()
    return True
