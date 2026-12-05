# ELVIK CLIP — Delivery Report

**Product:** ELVIK CLIP  
**Tagline:** Turn Long Videos Into Powerful Clips.  
**Company:** ELVIK  
**Date:** 2026-12-04  
**Repository:** https://github.com/hamzajscv/elvik-clip

## Status Summary (exact categories)

| Area | Status | Notes |
|---|---|---|
| Product identity / branding / UI | IMPLEMENTED LOCALLY | Dark/gold ELVIK identity, custom SVG logo, responsive pages. |
| Frontend build | TESTED LOCALLY | `npm run build` passed (Vite + TS). |
| Backend API + DB + auth + job system | IMPLEMENTED LOCALLY | FastAPI + SQLAlchemy + Alembic + JWT + PBKDF2 + rate limiting. |
| AI transcription (Whisper) | IMPLEMENTED LOCALLY / TESTED LOCALLY | `faster-whisper` tiny model, real speech transcribed in E2E. |
| Clip detection + scoring | IMPLEMENTED LOCALLY / TESTED LOCALLY | Deterministic transcript scoring; real clip candidates produced. |
| FFmpeg rendering + subtitles | IMPLEMENTED LOCALLY / TESTED LOCALLY | Real MP4 clips rendered; SRT/VTT generated. |
| Backend automated tests | TESTED LOCALLY | `35 passed, 1 skipped` (`pytest backend/tests -q`). |
| Local end-to-end processing | TESTED LOCALLY | Real register/upload/transcribe/detect/render/download/reopen/edit-reexport passed. |
| Frontend public HTTPS URL | DEPLOYED / VERIFIED IN PRODUCTION | GitHub Pages live and returns 200. |
| Backend public HTTPS API | BLOCKED | No no-card free host suitable for Whisper+FFmpeg+persistent storage (see limits). |
| Cloud DB connection | BLOCKED | No deployed cloud backend; Postgres supported by config. |
| Cloud migrations applied | BLOCKED | Migrations exist; applied locally. Cloud target not deployed. |
| Cloud full processing E2E | BLOCKED | Full pipeline verified locally; not on free cloud worker. |

## Public URLs

- **Public website URL (HTTPS):** https://hamzajscv.github.io/elvik-clip/ — **DEPLOYED / VERIFIED IN PRODUCTION** (HTTP 200, built app served).
- **Backend URL:** none deployed (blocked). Local: `http://127.0.0.1:8000`.
- **GitHub repository:** https://github.com/hamzajscv/elvik-clip
- **GitHub Pages workflow:** https://github.com/hamzajscv/elvik-clip/actions

## Architecture

- Frontend: React 18 + TypeScript + Vite + Tailwind CSS (HashRouter, runtime API config).
- Backend: Python FastAPI, SQLAlchemy ORM, Alembic migrations, JWT auth, PBKDF2 passwords.
- Pipeline: FFprobe metadata, FFmpeg audio extraction, `faster-whisper` transcription (word timestamps), rule-based clip scoring, FFmpeg rendering (9:16/1:1/16:9, crop/blur, burned subtitles, fades/volume).
- Jobs: DB-backed queue with real stages/progress, retries, cancellation, stale-job recovery.
- Storage: local disk abstraction (`storage/users/<user>/<project>/`) with cleanup; swappable for object storage.
- Deployment: GitHub Pages for static frontend; Docker/local worker for real processing.

## Technology Stack

- Frontend: React, TypeScript, Vite, Tailwind, React Router, lucide-react.
- Backend: FastAPI, Uvicorn, SQLAlchemy 2, Alembic, Pydantic, PyJWT, httpx, python-multipart.
- AI/Media: faster-whisper (CTranslate2), FFmpeg/FFprobe.
- DB: SQLite (local default), Postgres-compatible via `ELVIK_DATABASE_URL`.
- Tests: pytest, FastAPI TestClient, real FFmpeg-generated fixtures.

## Hosting / Free-Tier Decision

Evaluated (2026-12-04): GitHub Pages, Render, Neon, Supabase, Cloudflare, Fly/Railway/Koyeb class options.  
**Selected:** GitHub Pages for frontend (no card, static HTTPS).  
**Not selected for full AI worker:** free web compute tiers that are ephemeral/underpowered for Whisper+FFmpeg or require card/credits. See `docs/FREE_TIER_LIMITS.md`.

## Implemented Features

- Landing + marketing pages: Features, How it works, Pricing (free), About, Contact, Privacy, Terms.
- Auth: register/login/logout/me, JWT, hashed passwords, protected routes.
- Project flow: create project, rights confirmation, URL/upload source, ffprobe metadata, source preview.
- URL safety: http/https only, DNS resolve, blocks localhost/private/link-local/reserved IPs, blocks credentialed URLs, blocks common unsupported platforms, redirect revalidation.
- Upload safety: extension/size/duration validation, ffprobe validation.
- Processing: async job queue, real stage/progress, retry, cancel, failure messages.
- Transcription: real faster-whisper local model, timestamps/word timestamps, stored transcript reuse.
- Clip detection: scored candidates with title/description/topic/reason/start/end/duration.
- Clip output: real MP4 render, preview, download, SRT/VTT, subtitle styling, aspect ratio, crop mode/adjust, volume/mute/fades, re-render.
- Dashboard: projects, jobs, failed jobs, retry, storage usage, account info.
- Security: CORS config, env secrets, no shell command injection, per-user access checks.

## Not Implemented / Blocked

- **Public cloud backend/worker deployment:** BLOCKED (no-card free constraint). 
- **Persistent cloud object storage:** BLOCKED (no deployed cloud backend).
- **Password reset email:** BLOCKED (no free email service configured); not faked.
- **Visual scene understanding (goals/fights/visual jokes):** not claimed; architecture allows future addition.
- **Social OAuth:** not added (no fake buttons).
- **Payment/subscriptions:** intentionally not enabled.

## Test Results

### Backend automated tests (TESTED LOCALLY)

Command:
```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```
Result: **35 passed, 1 skipped, 1 warning in 8.39s** (skipped: optional model-download transcription test gate).

### Frontend build (TESTED LOCALLY)

Command:
```powershell
cd frontend
npm run build
```
Result: **passed** (`tsc -b && vite build`, 1615 modules, built).

### Local end-to-end real processing (TESTED LOCALLY)

Command:
```powershell
.\.venv\Scripts\python.exe scripts\e2e_local.py --url http://127.0.0.1:8000 --video storage/test_assets/elvik_test.mp4
```
Result: **ALL CHECKS PASSED**. Evidence:
- registered account, authenticated `/me`
- uploaded real 32.75s MP4 (generated locally with FFmpeg; permitted test asset)
- real job stages observed: queued -> transcribing -> rendering -> completed
- real transcript: `language=en`, 428 chars, 6 segments, word timestamps present
- 2 real clips detected (e.g. 5.4–21.1s score 86.2, 19.2–31.7s score 83.8)
- rendered clip downloaded (382141 bytes), ffprobe confirmed playable video (`duration=15.73s 640x360` audio+video)
- SRT/VTT downloaded
- project reopened with persisted results (`status=completed, clips=2`)
- clip edited and re-exported (real render job completed)

### Production verification (VERIFIED IN PRODUCTION)

- `https://hamzajscv.github.io/elvik-clip/` -> **HTTP 200** (GitHub Pages, contains ELVIK CLIP app shell/assets).
- `https://hamzajscv.github.io/elvik-clip/config.js` -> **HTTP 200**.
- GitHub Actions Pages deploy workflow: **success**.

## Known Bugs / Limitations

- Public site is frontend-only unless pointed at a running backend (`frontend/public/config.js` or localStorage `elvik_api_url`). Processing on GitHub Pages alone is not possible.
- Local Whisper "tiny" model is used by default for free-tier CPU feasibility; accuracy is lower than larger models.
- URL ingestion supports direct public media URLs; platform pages (YouTube etc.) are intentionally rejected with an explanation.
- No email password reset.
- SQLite default is for local/dev; use Postgres for real multi-user cloud deployment.

## How to use

### Public frontend
1. Open https://hamzajscv.github.io/elvik-clip/.
2. The UI loads publicly. For real processing, run backend locally and set API URL (see below).

### Full local processing (real)
1. Install Python 3.11+, Node 20+, FFmpeg.
2. `uv venv --python 3.11 .venv` and install `backend/requirements.txt`.
3. Copy `.env.example` to `.env`; set `ELVIK_SECRET_KEY`.
4. Run migrations: `cd backend; ..\.venv\Scripts\python.exe -m alembic upgrade head`
5. Start API: `..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
6. Start frontend: `cd frontend; npm install; npm run dev` (or use deployed Pages).
7. Register, create project, confirm rights, upload a permitted video, process, preview/download clips.

### Point deployed frontend at a local backend
- Serve backend with CORS allowing `https://hamzajscv.github.io` (set `ELVIK_ALLOWED_ORIGINS`).
- In browser console on the Pages site: `localStorage.setItem('elvik_api_url','http://127.0.0.1:8000'); location.reload();`

## Security / compliance notes

- No secrets committed; `.env` ignored.
- No payment card or paid service activated.
- Only user-permitted videos should be processed.
- SSRF/private-network URL protections implemented.
- FFmpeg invoked with argument lists (no shell injection).
