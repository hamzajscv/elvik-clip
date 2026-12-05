"""Pydantic request/response schemas."""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _email(value: str) -> str:
    v = value.strip().lower()
    if not EMAIL_RE.match(v) or len(v) > 255:
        raise ValueError("invalid email address")
    return v

from .config import bounded_int, settings


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(ORMModel):
    id: str
    email: str
    name: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class RegisterIn(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default="", max_length=120)

    _normalize_email = field_validator("email")(_email)


class LoginIn(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)

    _normalize_email = field_validator("email")(_email)


class ProjectSettings(BaseModel):
    title: str = Field(default="Untitled project", min_length=1, max_length=255)
    source_type: str = Field(default="upload", pattern="^(upload|url)$")
    source_url: str | None = Field(default=None, max_length=2048)
    rights_confirmed: bool = False
    language: str = Field(default="auto", max_length=16)
    clip_duration: int = Field(default=30, ge=5, le=300)
    clip_count: int = Field(default=5, ge=1, le=8)
    aspect_ratio: str = Field(default="original", pattern="^(original|9:16|1:1|16:9)$")
    crop_mode: str = Field(default="center", pattern="^(original|center|blurred)$")

    @field_validator("source_url")
    @classmethod
    def strip_url(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v


class ProjectPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    language: str | None = Field(default=None, max_length=16)
    clip_duration: int | None = Field(default=None, ge=5, le=300)
    clip_count: int | None = Field(default=None, ge=1, le=8)
    aspect_ratio: str | None = Field(default=None, pattern="^(original|9:16|1:1|16:9)$")
    crop_mode: str | None = Field(default=None, pattern="^(original|center|blurred)$")


class ProjectOut(ORMModel):
    id: str
    user_id: str
    title: str
    source_type: str
    source_url: str | None = None
    original_filename: str | None = None
    rights_confirmed: bool
    language: str
    clip_duration: int
    clip_count: int
    aspect_ratio: str
    crop_mode: str
    probe: dict[str, Any] | None = None
    status: str
    error: str | None = None
    storage_bytes: int
    created_at: datetime
    updated_at: datetime
    has_source: bool = False
    has_transcript: bool = False
    clip_total: int = 0


class JobOut(ORMModel):
    id: str
    project_id: str
    kind: str
    status: str
    stage: str
    progress: int
    message: str | None = None
    error: str | None = None
    attempts: int
    max_attempts: int
    created_at: datetime
    updated_at: datetime
    finished_at: datetime | None = None


class TranscriptOut(ORMModel):
    language: str | None = None
    language_probability: float | None = None
    duration: float | None = None
    data: dict[str, Any]
    created_at: datetime | None = None


class SubtitleStyle(BaseModel):
    font_name: str = Field(default="Arial", max_length=80)
    font_size: int = Field(default=22, ge=8, le=96)
    primary_color: str = Field(default="#FFFFFF", max_length=16)
    outline_color: str = Field(default="#000000", max_length=16)
    back_color: str = Field(default="#000000", max_length=16)
    bold: bool = False
    italic: bool = False
    alignment: int = Field(default=2, ge=1, le=9)
    outline: int = Field(default=2, ge=0, le=10)
    shadow: int = Field(default=0, ge=0, le=10)
    background: bool = False
    margin_v: int = Field(default=24, ge=0, le=400)
    rtl: bool = False


class ClipPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    subtitle_text: str | None = Field(default=None, max_length=20000)
    subtitle_style: SubtitleStyle | None = None
    aspect_ratio: str | None = Field(default=None, pattern="^(original|9:16|1:1|16:9)$")
    crop_mode: str | None = Field(default=None, pattern="^(original|center|blurred)$")
    crop_adjust: float | None = Field(default=None, ge=-1.0, le=1.0)
    volume: float | None = Field(default=None, ge=0.0, le=4.0)
    mute: bool | None = None
    fade_in: float | None = Field(default=None, ge=0.0, le=10.0)
    fade_out: float | None = Field(default=None, ge=0.0, le=10.0)
    start: float | None = Field(default=None, ge=0.0)
    end: float | None = Field(default=None, ge=1.0)


class ClipOut(ORMModel):
    id: str
    project_id: str
    title: str
    description: str | None = None
    topic: str | None = None
    score: float
    reason: str | None = None
    start: float
    end: float
    duration: float
    status: str
    file_path: str | None = None
    subtitle_text: str | None = None
    subtitle_style: dict[str, Any] | None = None
    aspect_ratio: str
    crop_adjust: float | None = None
    volume: float
    mute: bool
    fade_in: float
    fade_out: float
    error: str | None = None
    created_at: datetime


class RenderIn(BaseModel):
    burned_subtitles: bool = True
    include_subtitles: bool = True


def sanitize_duration(value: int) -> int:
    allowed = settings.allowed_duration_list
    if value in allowed:
        return value
    return bounded_int(value, 5, 300, settings.default_clip_duration)
