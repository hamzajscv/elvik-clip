"""Initial schema: users, projects, jobs, transcripts, clips.

Revision ID: 0001_initial
"""
from __future__ import annotations

from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Models are the single source of truth; create_all is portable across
    # SQLite (local dev) and Postgres (free-tier cloud) without dialect-specific DDL.
    from app.database import Base
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    from app.database import Base
    from app import models  # noqa: F401

    Base.metadata.drop_all(bind=op.get_bind())
