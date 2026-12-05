"""ELVIK CLIP FastAPI application entry point."""
from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import __version__
from .config import settings
from .database import init_db
from .routers import auth, clips, health, jobs, projects
from .services import storage

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("elvik")

_cleanup_stop = threading.Event()


def _cleanup_loop() -> None:
    while not _cleanup_stop.wait(3600):
        try:
            result = storage.cleanup_expired()
            if result["temp"]:
                log.info("Cleaned %d expired temp files (%d bytes)", result["temp"], result["bytes"])
        except Exception:
            log.exception("Cleanup task failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()  # idempotent; production also runs `alembic upgrade head`
    storage.storage_root()
    log.info("%s v%s starting (%s)", settings.app_name, __version__, settings.environment)
    if settings.inprocess_worker:
        from .services.jobs import runner

        runner.start()
    cleanup_thread = threading.Thread(target=_cleanup_loop, name="elvik-cleanup", daemon=True)
    cleanup_thread.start()
    yield
    _cleanup_stop.set()
    if settings.inprocess_worker:
        from .services.jobs import runner

        runner.stop()
    log.info("%s stopped", settings.app_name)


app = FastAPI(
    title="ELVIK CLIP API",
    description="Turn long videos into powerful clips — REST API for the ELVIK CLIP platform.",
    version=__version__,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PermissionError)
async def permission_handler(_request: Request, exc: PermissionError):
    return JSONResponse(status_code=403, content={"detail": str(exc)})


@app.get("/", tags=["meta"])
def root():
    return {
        "product": "ELVIK CLIP",
        "company": "ELVIK",
        "tagline": "Turn Long Videos Into Powerful Clips.",
        "api": "/docs",
        "health": "/api/health",
        "ready": "/api/ready",
        "version": __version__,
    }


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(jobs.router)
app.include_router(clips.router)
