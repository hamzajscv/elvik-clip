"""Project CRUD, source ingestion, processing control."""
from __future__ import annotations

import os
import shutil
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Clip, Job, Project, Transcript, now, uid
from ..schemas import (
    JobOut,
    ProjectOut,
    ProjectPatch,
    ProjectSettings,
    TranscriptOut,
    ClipOut,
)
from ..security import get_current_user
from ..services import storage
from ..services.jobs import enqueue
from ..services.url_ingest import URLIngestError, validate_url

router = APIRouter(prefix="/api/projects", tags=["projects"])


def owned_project(db: Session, user_id: str, project_id: str) -> Project:
    p = db.scalar(select(Project).where(Project.id == project_id, Project.user_id == user_id))
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


def project_out(db: Session, p: Project) -> ProjectOut:
    data = ProjectOut.model_validate(p).model_dump()
    data["has_source"] = bool(p.source_path and storage.resolve_user_path(p.user_id, p.source_path).exists()) \
        if p.source_path else False
    data["has_transcript"] = bool(db.scalar(
        select(func.count()).select_from(Transcript).where(Transcript.project_id == p.id)
    ) or 0)
    data["clip_total"] = db.scalar(
        select(func.count()).select_from(Clip).where(Clip.project_id == p.id)
    ) or 0
    return ProjectOut(**data)


@router.get("", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db), user=Depends(get_current_user)):
    projects = db.scalars(
        select(Project).where(Project.user_id == user.id).order_by(Project.created_at.desc()).limit(100)
    ).all()
    return [project_out(db, p) for p in projects]


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectSettings,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if not payload.rights_confirmed:
        raise HTTPException(status_code=422, detail="You must confirm you have the rights to process this video")
    count = db.scalar(select(func.count()).select_from(Project).where(Project.user_id == user.id)) or 0
    if count >= settings.max_projects_per_user:
        raise HTTPException(
            status_code=429,
            detail=f"Free-tier limit reached: {settings.max_projects_per_user} active projects per account",
        )
    if payload.clip_count > settings.max_clips_per_project:
        raise HTTPException(
            status_code=422,
            detail=f"Maximum {settings.max_clips_per_project} clips per video on the free tier",
        )
    source_url = None
    if payload.source_type == "url":
        if not payload.source_url:
            raise HTTPException(status_code=422, detail="A video URL is required")
        try:
            source_url = validate_url(payload.source_url)
        except URLIngestError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
    project = Project(
        id=uid(), user_id=user.id, title=payload.title.strip()[:255],
        source_type=payload.source_type, source_url=source_url,
        rights_confirmed=True, language=payload.language,
        clip_duration=payload.clip_duration, clip_count=payload.clip_count,
        aspect_ratio=payload.aspect_ratio, crop_mode=payload.crop_mode,
        status="draft",
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project_out(db, project)


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return project_out(db, owned_project(db, user.id, project_id))


@router.get("/{project_id}/source")
def get_source(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Authenticated stream of the original source video for in-app preview."""
    p = owned_project(db, user.id, project_id)
    if not p.source_path:
        raise HTTPException(status_code=404, detail="No source file for this project")
    path = storage.resolve_user_path(user.id, p.source_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Source file is missing")
    ext = path.suffix.lower()
    media_types = {
        ".mp4": "video/mp4", ".mov": "video/quicktime",
        ".mkv": "video/x-matroska", ".webm": "video/webm",
    }
    return FileResponse(path, media_type=media_types.get(ext, "application/octet-stream"))


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: str,
    payload: ProjectPatch,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = owned_project(db, user.id, project_id)
    if p.status in {"processing", "queued"}:
        raise HTTPException(status_code=409, detail="Cannot edit settings while the project is processing")
    changes = payload.model_dump(exclude_unset=True)
    for key, value in changes.items():
        if value is not None:
            setattr(p, key, value)
    p.updated_at = now()
    db.commit()
    db.refresh(p)
    return project_out(db, p)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = owned_project(db, user.id, project_id)
    storage.delete_project_files(user.id, project_id)
    db.delete(p)
    db.commit()


@router.post("/{project_id}/upload", response_model=ProjectOut)
async def upload_source(
    project_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = owned_project(db, user.id, project_id)
    if not p.rights_confirmed:
        raise HTTPException(status_code=422, detail="Rights confirmation is required before uploading")
    if p.status in {"processing", "queued"}:
        raise HTTPException(status_code=409, detail="Project is currently processing")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in settings.allowed_extension_list:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(settings.allowed_extension_list)}",
        )
    work_dir = storage.project_dir(user.id, p.id)
    tmp_name = storage.new_temp_filename(ext)
    tmp = work_dir / tmp_name
    written = 0
    limit = settings.max_upload_mb * 1024 * 1024
    try:
        with tmp.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                written += len(chunk)
                if written > limit:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Upload exceeds the {settings.max_upload_mb} MB free-tier limit",
                    )
                out.write(chunk)
        if written == 0:
            raise HTTPException(status_code=422, detail="Empty upload")
        storage.validate_upload_path(file.filename or "", written)

        # Validate the media itself with ffprobe; reject corrupt/non-video files.
        from ..pipeline import MediaError, probe_media

        try:
            meta = probe_media(str(tmp))
        except MediaError as exc:
            raise HTTPException(status_code=422, detail=f"Invalid video file: {exc}")
        if meta["duration"] > settings.max_video_duration_seconds:
            raise HTTPException(
                status_code=422,
                detail=f"Video exceeds the {settings.max_video_duration_seconds}s free-tier duration limit",
            )
        final_name = storage.new_source_filename(ext)
        final = work_dir / final_name
        os.replace(tmp, final)
        if p.source_path:
            old = storage.resolve_user_path(user.id, p.source_path)
            if old.exists() and old != final:
                old.unlink(missing_ok=True)
        p.source_type = "upload"
        p.source_url = None
        p.source_path = storage.relative_path(user.id, p.id, final_name)
        p.original_filename = (file.filename or "video")[:255]
        p.probe = meta
        p.storage_bytes = written
        p.status = "draft"
        p.error = None
        db.commit()
        db.refresh(p)
        return project_out(db, p)
    finally:
        tmp.unlink(missing_ok=True)
        await file.close()


def _start_processing(db: Session, p: Project, retry: bool = False) -> Job:
    if not p.source_path:
        raise HTTPException(status_code=422, detail="Upload a video or provide a valid URL before processing")
    src = storage.resolve_user_path(p.user_id, p.source_path)
    if not src.exists():
        raise HTTPException(status_code=422, detail="The source file is missing — upload it again")
    running = db.scalar(
        select(func.count()).select_from(Job).where(
            Job.project_id == p.id, Job.status.in_(("queued", "running"))
        )
    )
    if running:
        raise HTTPException(status_code=409, detail="A job is already active for this project")
    if retry:
        failed_clips = db.scalars(
            select(Clip).where(Clip.project_id == p.id, Clip.status.in_(("failed", "pending")))
        ).all()
        for clip in failed_clips:
            clip.status = "pending"
    p.status = "queued"
    p.error = None
    return enqueue(db, p.id, "process")


@router.post("/{project_id}/process", response_model=JobOut, status_code=status.HTTP_202_ACCEPTED)
def process_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return _start_processing(db, owned_project(db, user.id, project_id))


@router.post("/{project_id}/retry", response_model=JobOut, status_code=status.HTTP_202_ACCEPTED)
def retry_project(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return _start_processing(db, owned_project(db, user.id, project_id), retry=True)


@router.get("/{project_id}/jobs", response_model=list[JobOut])
def list_jobs(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_project(db, user.id, project_id)
    return db.scalars(
        select(Job).where(Job.project_id == project_id).order_by(Job.created_at.desc()).limit(50)
    ).all()


@router.get("/{project_id}/transcript", response_model=TranscriptOut)
def get_transcript(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_project(db, user.id, project_id)
    t = db.scalar(select(Transcript).where(Transcript.project_id == project_id))
    if not t:
        raise HTTPException(status_code=404, detail="Transcript is not ready yet")
    return TranscriptOut.model_validate(t)


@router.get("/{project_id}/clips", response_model=list[ClipOut])
def list_clips(project_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_project(db, user.id, project_id)
    return db.scalars(
        select(Clip).where(Clip.project_id == project_id).order_by(Clip.score.desc())
    ).all()
