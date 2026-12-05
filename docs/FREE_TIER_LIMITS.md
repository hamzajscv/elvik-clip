# Free-Tier Limits & Provider Evaluation

Date evaluated: 2026-12-04 (web research + provider docs pages cited in session).

## Hard constraints applied

- No payment card / no paid plan / no paid trial activation.
- No paid AI APIs.
- Must be honest about what cannot run for free.

## Options considered

| Provider | Free? | Card? | Fit for this project | Notes |
|---|---|---:|---|---|
| GitHub Pages | Yes | No | Frontend only | Static HTTPS hosting. Perfect for Vite SPA. No backend. |
| Render (web service) | Free instance exists | No (per docs) | Not suitable for Whisper/FFmpeg worker | Sleeps on idle; ephemeral filesystem; limited CPU/RAM; free Postgres expires (30 days). |
| Neon Postgres | Yes (free plan) | No (per docs) | DB only | Useful if backend hosted elsewhere; cannot run worker. |
| Supabase Postgres | Yes (free plan) | No (per docs) | DB only | Pauses after inactivity on free tier; DB only. |
| Cloudflare Pages/Workers | Yes | No for basic | Not suitable | Static ok; Workers not suited to long FFmpeg/Whisper video processing. |
| Railway | limited trial/credit model | often verification/changes over time | Unreliable for no-card always-on worker | Not selected. |
| Fly.io | no traditional free always-on VM for new orgs | card required for meaningful use | Not selected | Trial/credit model changed. |
| Koyeb | limited free tier | varies | risky for media AI | Instance size/sleep not fit for Whisper. |

## Selected practical architecture

- **Frontend:** GitHub Pages (public HTTPS, no card). **DEPLOYED.**
- **Backend/Worker:** FastAPI + FFmpeg + faster-whisper runnable locally/Docker/self-host (real). **Cloud deployment BLOCKED by no-card free compute/storage constraints.**
- **Database:** SQLite local default; Postgres supported via `ELVIK_DATABASE_URL` (Neon/Supabase possible when backend host exists).

## Application-enforced free limits (configurable)

- Max upload: 250 MB (`ELVIK_MAX_UPLOAD_MB`)
- Max video duration: 900 s (`ELVIK_MAX_VIDEO_DURATION_SECONDS`)
- Max clips/project: 8
- Max projects/user: 12
- Max concurrent jobs: 1
- Temp file TTL: 24h
- URL downloads: http/https public hosts only, max 250 MB

## What this means

The product is real and processes real videos locally. Public HTTPS frontend is real. A fully free, no-card, persistent cloud backend that can run Whisper+FFmpeg for user videos was not credibly available; claiming otherwise would be false.
