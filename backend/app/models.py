"""Database models. Every project-owned row is scoped to a user_id."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def uid() -> str:
    return str(uuid.uuid4())


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(String(36), primary_key=True, default=uid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False, default="")
    password_hash = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)

    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "projects"
    id = Column(String(36), primary_key=True, default=uid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False, default="Untitled project")
    source_type = Column(String(16), nullable=False, default="upload")  # upload | url
    source_url = Column(Text, nullable=True)
    source_path = Column(Text, nullable=True)  # relative to storage root
    original_filename = Column(String(255), nullable=True)
    rights_confirmed = Column(Boolean, nullable=False, default=False)
    language = Column(String(16), nullable=False, default="auto")
    clip_duration = Column(Integer, nullable=False, default=30)
    clip_count = Column(Integer, nullable=False, default=5)
    aspect_ratio = Column(String(8), nullable=False, default="original")
    crop_mode = Column(String(16), nullable=False, default="center")
    probe = Column(JSON, nullable=True)
    status = Column(String(24), nullable=False, default="draft")  # draft, queued, processing, completed, failed
    error = Column(Text, nullable=True)
    storage_bytes = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now, onupdate=now)

    owner = relationship("User", back_populates="projects")
    jobs = relationship("Job", back_populates="project", cascade="all, delete-orphan")
    transcript = relationship("Transcript", back_populates="project", cascade="all, delete-orphan", uselist=False)
    clips = relationship("Clip", back_populates="project", cascade="all, delete-orphan")


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (Index("ix_jobs_claim", "status", "created_at"),)
    id = Column(String(36), primary_key=True, default=uid)
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    kind = Column(String(16), nullable=False, default="process")  # process | render
    status = Column(String(20), nullable=False, default="queued", index=True)  # queued,running,succeeded,failed,cancelled
    stage = Column(String(32), nullable=False, default="queued")
    progress = Column(Integer, nullable=False, default=0)
    message = Column(Text, nullable=True)
    error = Column(Text, nullable=True)
    attempts = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    payload = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now, onupdate=now)
    finished_at = Column(DateTime(timezone=True), nullable=True)

    project = relationship("Project", back_populates="jobs")


class Transcript(Base):
    __tablename__ = "transcripts"
    id = Column(String(36), primary_key=True, default=uid)
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    language = Column(String(16), nullable=True)
    language_probability = Column(Float, nullable=True)
    duration = Column(Float, nullable=True)
    data = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)

    project = relationship("Project", back_populates="transcript")


class Clip(Base):
    __tablename__ = "clips"
    id = Column(String(36), primary_key=True, default=uid)
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False, default="Clip")
    description = Column(Text, nullable=True)
    topic = Column(String(120), nullable=True)
    score = Column(Float, nullable=False, default=0.0)
    reason = Column(Text, nullable=True)
    start = Column(Float, nullable=False)
    end = Column(Float, nullable=False)
    duration = Column(Float, nullable=False)
    status = Column(String(20), nullable=False, default="pending")  # pending, rendering, ready, failed
    file_path = Column(Text, nullable=True)
    subtitle_text = Column(Text, nullable=True)
    subtitle_style = Column(JSON, nullable=True)
    aspect_ratio = Column(String(8), nullable=False, default="original")
    crop_adjust = Column(Float, nullable=True)
    volume = Column(Float, nullable=False, default=1.0)
    mute = Column(Boolean, nullable=False, default=False)
    fade_in = Column(Float, nullable=False, default=0.0)
    fade_out = Column(Float, nullable=False, default=0.0)
    error = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now, index=True)

    project = relationship("Project", back_populates="clips")
