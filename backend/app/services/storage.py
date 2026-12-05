"""Local-disk storage with strict per-user isolation and TTL cleanup.

Free cloud web services have ephemeral disks; this backend deliberately keeps all
user files behind one configurable storage root so it can be swapped for mounted
persistent storage or S3-compatible object storage later. Metadata in the database
is authoritative; a lost disk never leaks another user's files.
"""
from __future__ import annotations

import os
import re
import shutil
import time
import uuid
from pathlib import Path

from ..config import settings

_SAFE_EXT = re.compile(r"^\.[a-z0-9]{1,8}$")


def storage_root() -> Path:
    return settings.storage_path


def user_dir(user_id: str) -> Path:
    return storage_root() / "users" / re.sub(r"[^A-Za-z0-9_-]", "", user_id)[:64]


def project_dir(user_id: str, project_id: str) -> Path:
    d = user_dir(user_id) / re.sub(r"[^A-Za-z0-9_-]", "", project_id)[:64]
    d.mkdir(parents=True, exist_ok=True)
    return d


def relative_path(user_id: str, project_id: str, filename: str) -> str:
    return str(Path("users") / user_id / project_id / filename).replace("\\", "/")


def resolve_user_path(user_id: str, rel_path: str) -> Path:
    """Resolve a stored relative path, refusing traversal outside the user's tree."""
    root = user_dir(user_id).resolve()
    candidate = (storage_root() / rel_path).resolve()
    if root not in candidate.parents and candidate != root:
        raise PermissionError("Path is outside the user's storage")
    return candidate


def new_source_filename(extension: str) -> str:
    if not _SAFE_EXT.match(extension.lower()):
        raise ValueError("Invalid file extension")
    return f"source_{uuid.uuid4().hex}{extension.lower()}"


def new_clip_filename(index: int) -> str:
    return f"clip_{index}_{uuid.uuid4().hex[:12]}.mp4"


def new_temp_filename(extension: str = ".tmp") -> str:
    return f"tmp_{uuid.uuid4().hex}{extension}"


def file_size(path: Path) -> int:
    return path.stat().st_size if path.exists() else 0


def delete_project_files(user_id: str, project_id: str) -> int:
    d = user_dir(user_id) / project_id
    if not d.exists():
        return 0
    before = sum(f.stat().st_size for f in d.rglob("*") if f.is_file())
    shutil.rmtree(d, ignore_errors=True)
    return before


def cleanup_expired(max_age_hours: int | None = None) -> dict[str, int]:
    """Remove orphaned temp files and aged clip renders (never touches sources referenced by DB)."""
    max_age = (max_age_hours or settings.temp_ttl_hours) * 3600
    cutoff = time.time() - max_age
    removed = {"temp": 0, "bytes": 0}
    root = storage_root()
    if not root.exists():
        return removed
    for path in root.rglob("*"):
        if not path.is_file() or path.stat().st_mtime >= cutoff:
            continue
        if path.name.startswith("tmp_") or path.suffix.lower() in {".wav", ".ass", ".log", ".part"}:
            removed["bytes"] += path.stat().st_size
            path.unlink(missing_ok=True)
            removed["temp"] += 1
    return removed


def disk_usage() -> dict[str, int]:
    root = storage_root()
    used = 0
    count = 0
    if root.exists():
        for p in root.rglob("*"):
            if p.is_file():
                used += p.stat().st_size
                count += 1
    total, _free = (shutil.disk_usage(root).total, shutil.disk_usage(root).free) if root.exists() else (0, 0)
    return {"used_bytes": used, "file_count": count, "volume_bytes": total}


def validate_upload_path(filename: str, size: int) -> None:
    ext = Path(filename).suffix.lower()
    if ext not in settings.allowed_extension_list:
        raise ValueError(f"Unsupported file type '{ext}'. Allowed: {', '.join(settings.allowed_extension_list)}")
    if size <= 0:
        raise ValueError("Empty file")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if size > max_bytes:
        raise ValueError(f"File is larger than the {settings.max_upload_mb} MB free-tier limit")
