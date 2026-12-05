# Deployment

## Reality check (read first)

ELVIK CLIP has two deployable parts:

| Part | Can deploy to free no-card HTTPS? | Status |
|---|---|---|
| Frontend (static Vite build) | Yes — GitHub Pages | Deployable |
| Backend API + DB + FFmpeg + Whisper worker | Not reliably on evaluated no-card free web hosts | Blocked for fully free cloud processing |

Why: Whisper (`faster-whisper` + model) and FFmpeg need CPU/RAM/time and persistent disk for uploads/renders. Free web tiers that don't require cards are either static-only (Pages/Netlify/Vercel static), too small/ephemeral for media AI (common free web services), or require a card/account verification for the compute shape needed. See `FREE_TIER_LIMITS.md`.

## Frontend (GitHub Pages) — deployed

1. Push repo to GitHub (`hamzajscv/elvik-clip`).
2. In GitHub repo Settings → Pages → Source: GitHub Actions.
3. The workflow `.github/workflows/deploy-pages.yml` builds `frontend/` and deploys `dist/`.
4. Optional: set repository variable `VITE_API_URL` to a deployed backend HTTPS URL.

The frontend uses HashRouter and relative asset paths (`base: './'`) so it works on GitHub Pages.

## Backend (local / self-hosted / Docker) — production-oriented

### Local (Windows)

```powershell
uv venv --python 3.11 .venv
uv pip install --python .venv\Scripts\python.exe -r backend/requirements.txt
copy .env.example .env
# set ELVIK_SECRET_KEY to a long random value
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### Docker

```bash
docker build -f backend/Dockerfile -t elvik-clip-api .
docker run --env-file .env -p 8000:8000 -v elvik_data:/data elvik-clip-api
```

### Production env vars

- `ELVIK_SECRET_KEY` (required, strong random)
- `ELVIK_DATABASE_URL` (Postgres for production; SQLite only for local/dev)
- `ELVIK_STORAGE_DIR` persistent mounted volume
- `ELVIK_ALLOWED_ORIGINS` your frontend origin(s)
- `ELVIK_INPROCESS_WORKER=true` for single-container; `false` + run `python -m app.worker` for split worker

### Database migrations

```bash
cd backend
alembic upgrade head
```

## "No-card free cloud" option evaluation

- **GitHub Pages**: frontend only. No backend.
- **Render free web service**: no card stated, but free instances sleep and are not suitable for long CPU/RAM Whisper jobs; disk ephemeral; free Postgres expires after 30 days. Not viable for full pipeline.
- **Cloudflare Workers/Pages**: no card for basic, but Python+FFmpeg+Whisper+large uploads are not a fit for Worker runtime limits.
- **Neon/Supabase Postgres free**: no card (per docs), but DB-only; does not run the worker.
- **Koyeb/Fly/Railway**: pricing/trial changed; free always-on compute for this workload is not reliably available without card/credits.

**Conclusion:** deploy frontend publicly on GitHub Pages; provide full backend/worker for local Docker/self-hosted run. Do not claim fake cloud AI processing.
