# ELVIK CLIP

**Turn Long Videos Into Powerful Clips.**

ELVIK CLIP is an independent AI video-clipping web platform by ELVIK. It accepts a permitted video (upload or direct public URL), extracts audio, transcribes speech with a local open-source Whisper model (`faster-whisper`), scores transcript moments to select strong clip candidates, renders real MP4 clips with FFmpeg, and lets users preview/edit/download clips with subtitles.

## What is real in this repository

- Full-stack app: React + TypeScript + Vite + Tailwind frontend; FastAPI + SQLAlchemy backend.
- Real AI pipeline: FFmpeg audio extraction + `faster-whisper` transcription + deterministic transcript scoring + FFmpeg clip rendering.
- Real job system: DB-backed queue, server-side stage/progress, retries, cancellation, failure states.
- Real auth/security: PBKDF2 password hashing, JWT bearer auth, per-user project ownership, SSRF-safe URL validation, upload validation, rate limiting, safe FFmpeg argument lists.
- Real tests: backend unit/API tests and a local end-to-end processing test (see `docs/TESTING.md`).

## Quick start (local, full processing)

Prerequisites: Python 3.11+, Node 20+, FFmpeg/FFprobe on PATH.

```powershell
# Backend
cd C:\path\to\elvik-clip
uv venv --python 3.11 .venv
uv pip install --python .venv\Scripts\python.exe -r backend/requirements.txt
copy .env.example .env
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# Frontend (new terminal)
cd C:\path\to\elvik-clip\frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite app uses `VITE_API_URL` (default `http://localhost:8000`).

## Docker (local demo)

```bash
cp .env.example .env
docker compose up --build
```

API: http://localhost:8000 (`/docs`, `/api/health`, `/api/ready`). Frontend: http://localhost:5173.

## Repository layout

```text
backend/    FastAPI app, SQLAlchemy models, Alembic migrations, pipeline, tests
frontend/   React/Vite/Tailwind app
scripts/    Local E2E script
docs/       Architecture, API, deployment, testing, free-tier limits
```

## Important deployment truth

The **frontend** is deployable to GitHub Pages (public HTTPS). The **full AI/video processing backend** (FastAPI + FFmpeg + Whisper model + persistent storage) cannot run reliably on the no-card free web hosts evaluated for this release: free Python web instances are too small for Whisper/FFmpeg workloads and have ephemeral disks, and object storage/database offerings with enough permanence/features often require cards or are limited. The backend is production-oriented and deployable on a suitable host, but a fully free, no-card, always-on cloud worker for Whisper+FFmpeg was **not** available. See `docs/FREE_TIER_LIMITS.md` and `DELIVERY_REPORT.md`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [Free-tier limits](docs/FREE_TIER_LIMITS.md)
- [Delivery report](DELIVERY_REPORT.md)

## License / rights

Users must only upload or process videos they own or have permission to use. See [Terms](docs/TERMS_SUMMARY.md) and in-app Terms/Privacy pages.
