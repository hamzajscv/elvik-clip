"""Clip inspection, editing, export and subtitle downloads."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import FileResponse, PlainTextResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Clip, Job, Project, Transcript, now
from ..schemas import ClipOut, JobOut, RenderIn
from ..security import get_current_user
from ..services import storage
from ..services.jobs import enqueue
from ..services.subtitles import build_clip_vtt, clip_cues

router = APIRouter(prefix="/api/clips", tags=["clips"])


def owned_clip(db: Session, user_id: str, clip_id: str) -> Clip:
    clip = db.scalar(
        select(Clip).join(Project, Clip.project_id == Project.id).where(
            Clip.id == clip_id, Project.user_id == user_id
        )
    )
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    return clip


@router.get("/{clip_id}", response_model=ClipOut)
def get_clip(clip_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return owned_clip(db, user.id, clip_id)


@router.patch("/{clip_id}", response_model=ClipOut)
def edit_clip(
    clip_id: str,
    changes: dict,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Accepts any subset of ClipPatch fields (validated again below)."""
    from ..schemas import ClipPatch

    payload = ClipPatch.model_validate(changes)
    clip = owned_clip(db, user.id, clip_id)
    project = db.get(Project, clip.project_id)
    active = db.scalar(
        select(Job).where(Job.project_id == project.id, Job.status.in_(("queued", "running")))
    )
    if active:
        raise HTTPException(status_code=409, detail="Wait for the current job to finish before editing")
    data = payload.model_dump(exclude_unset=True)
    new_start = float(data.get("start") if data.get("start") is not None else clip.start)
    new_end = float(data.get("end") if data.get("end") is not None else clip.end)
    max_duration = float((project.probe or {}).get("duration") or new_end)
    if new_start < 0 or new_end > max_duration + 0.5 or new_end - new_start < 1.0:
        raise HTTPException(
            status_code=422,
            detail=f"Trim must be within 0–{max_duration:.0f}s and at least 1 second long",
        )
    style = dict(clip.subtitle_style or {})
    if data.get("subtitle_style"):
        style.update({k: v for k, v in data["subtitle_style"].items() if v is not None})
        data.pop("subtitle_style")
        data["subtitle_style"] = style
    for key, value in data.items():
        if value is not None:
            setattr(clip, key, value)
    clip.start = round(new_start, 3)
    clip.end = round(new_end, 3)
    clip.duration = round(new_end - new_start, 3)
    project.updated_at = now()
    db.commit()
    db.refresh(clip)
    return clip


@router.post("/{clip_id}/render", response_model=JobOut, status_code=status.HTTP_202_ACCEPTED)
def render_clip_endpoint(
    clip_id: str,
    options: RenderIn,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    clip = owned_clip(db, user.id, clip_id)
    project = db.get(Project, clip.project_id)
    active = db.scalar(
        select(Job).where(Job.project_id == project.id, Job.status.in_(("queued", "running")))
    )
    if active:
        raise HTTPException(status_code=409, detail="A render job is already in progress")
    pending = db.scalars(
        select(Job).where(Job.project_id == project.id, Job.status == "failed", Job.kind == "render")
    ).all()
    for old in pending:
        db.delete(old)
    return enqueue(db, project.id, "render", {
        "clip_id": clip.id,
        "index": 0,
        "include_subtitles": options.include_subtitles,
        "burned_subtitles": options.burned_subtitles,
        "crop_mode": project.crop_mode,
    })


@router.get("/{clip_id}/download")
def download_clip(clip_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    clip = owned_clip(db, user.id, clip_id)
    project = db.get(Project, clip.project_id)
    if not clip.file_path:
        raise HTTPException(status_code=404, detail="This clip has not been rendered yet")
    path = storage.resolve_user_path(user.id, clip.file_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Rendered file is missing")
    safe_name = "".join(c for c in clip.title if c.isalnum() or c in " -_")[:60].strip() or "clip"
    return FileResponse(
        path, media_type="video/mp4", filename=f"{safe_name}_{clip.id[:8]}.mp4"
    )


@router.get("/{clip_id}/subtitles/srt")
def download_srt(clip_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    clip = owned_clip(db, user.id, clip_id)
    project = db.get(Project, clip.project_id)
    t = db.scalar(select(Transcript).where(Transcript.project_id == project.id))
    cues = clip_cues(t.data if t else {"segments": []}, clip)
    from ..pipeline.subtitles import build_srt_text

    text = build_srt_text({"language": project.language, "segments": cues})
    return PlainTextResponse(
        text, headers={"Content-Disposition": f'attachment; filename="{clip.id[:8]}.srt"'},
        media_type="application/x-subrip",
    )


@router.get("/{clip_id}/subtitles/vtt")
def download_vtt(clip_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    clip = owned_clip(db, user.id, clip_id)
    project = db.get(Project, clip.project_id)
    t = db.scalar(select(Transcript).where(Transcript.project_id == project.id))
    text = build_clip_vtt(t.data if t else {"segments": []}, clip, project.language)
    return PlainTextResponse(
        text, headers={"Content-Disposition": f'attachment; filename="{clip.id[:8]}.vtt"'},
        media_type="text/vtt",
    )
