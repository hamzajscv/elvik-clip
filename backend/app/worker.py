"""Standalone background worker.

Run with:  python -m app.worker
Set ELVIK_INPROCESS_WORKER=false on the API when running this separately.
The worker only touches the database and the configured storage directory, so it
can be deployed on a different host from the API.
"""
from __future__ import annotations

import logging
import sys

from .config import settings
from .database import init_db
from .services.jobs import runner

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("elvik.worker")


def main() -> int:
    init_db()
    log.info(
        "ELVIK CLIP worker starting — queue poll %.1fs, model '%s', jobs/run=%d",
        settings.job_poll_interval_seconds,
        settings.whisper_model_size,
        settings.max_concurrent_jobs,
    )
    try:
        runner.run_forever()
    except KeyboardInterrupt:
        log.info("Worker interrupted by user")
    return 0


if __name__ == "__main__":
    sys.exit(main())
