"""Job status and cancellation endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Job, Project
from ..schemas import JobOut
from ..security import get_current_user
from ..services.jobs import cancel_job

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


def owned_job(db: Session, user_id: str, job_id: str) -> Job:
    job = db.scalar(
        select(Job).join(Project, Job.project_id == Project.id).where(
            Job.id == job_id, Project.user_id == user_id
        )
    )
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return owned_job(db, user.id, job_id)


@router.post("/{job_id}/cancel", response_model=JobOut)
def cancel(job_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    job = owned_job(db, user.id, job_id)
    if not cancel_job(db, job):
        raise HTTPException(status_code=409, detail="Job has already finished")
    return job
