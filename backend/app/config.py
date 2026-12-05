"""Central configuration. All secrets come from environment variables."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="ELVIK_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- Core ---
    app_name: str = "ELVIK CLIP"
    environment: str = "development"
    secret_key: str = "dev-only-insecure-secret-change-via-ELVIK_SECRET_KEY"
    access_token_expire_minutes: int = 60 * 24 * 7

    # --- Database ---
    # SQLite is used for local development. Production can set a Neon/Supabase
    # Postgres connection string here (postgres://... or postgresql://...).
    database_url: str = f"sqlite:///{ROOT / 'data' / 'elvik.db'}"

    # --- Storage ---
    storage_dir: str = str(ROOT / "storage")
    temp_ttl_hours: int = 24
    max_upload_mb: int = 250
    max_download_mb: int = 250
    max_video_duration_seconds: int = 900
    allowed_extensions: str = ".mp4,.mov,.mkv,.webm"

    # --- Processing limits (free-tier aware) ---
    max_clips_per_project: int = 8
    max_projects_per_user: int = 12
    max_concurrent_jobs: int = 1
    job_max_attempts: int = 3
    job_timeout_seconds: int = 1800
    job_poll_interval_seconds: float = 1.0
    job_claim_stale_seconds: int = 1800
    inprocess_worker: bool = True

    # --- AI / Video ---
    whisper_model_size: str = "tiny"
    whisper_device: str = "auto"
    model_dir: str = ""
    ffmpeg_path: str = "ffmpeg"
    ffprobe_path: str = "ffprobe"
    default_clip_duration: int = 30
    allowed_clip_durations: str = "15,30,45,60,90"

    # --- Security ---
    rate_limit_per_minute: int = 60
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def database_path(self) -> Path | None:
        if self.database_url.startswith("sqlite:///"):
            raw = self.database_url[len("sqlite:///") :]
            if raw and not raw.startswith("file:"):
                return Path(raw)
        return None

    @property
    def allowed_extension_list(self) -> list[str]:
        return [x.strip().lower() for x in self.allowed_extensions.split(",") if x.strip()]

    @property
    def allowed_duration_list(self) -> list[int]:
        return [int(x) for x in self.allowed_clip_durations.split(",") if x.strip()]

    @property
    def cors_origins(self) -> list[str]:
        return [x.strip() for x in self.allowed_origins.split(",") if x.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()


def bounded_int(value: int, low: int, high: int, fallback: int) -> int:
    try:
        v = int(value)
    except (TypeError, ValueError):
        return fallback
    return max(low, min(high, v))


def env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default
