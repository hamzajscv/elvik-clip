"""SQLAlchemy engine/session setup supporting SQLite (dev) and Postgres (prod)."""
from __future__ import annotations

from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def _make_engine():
    url = settings.database_url
    if url.startswith("sqlite"):
        db_path = settings.database_path
        if db_path:
            db_path.parent.mkdir(parents=True, exist_ok=True)
        # check_same_thread=False: the background job worker uses its own sessions.
        engine = create_engine(
            url, connect_args={"check_same_thread": False}, pool_pre_ping=True, future=True
        )

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _record):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL")
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA busy_timeout=10000")
            cur.close()

        return engine
    # Postgres: psycopg v3, pool recycling keeps serverless/ pooled connections healthy.
    return create_engine(
        url.replace("postgres://", "postgresql+psycopg://", 1),
        pool_pre_ping=True,
        pool_recycle=300,
        future=True,
    )


engine = _make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables when migrations are not used (local development only)."""
    from . import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
