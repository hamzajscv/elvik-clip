# Architecture

## Overview

ELVIK CLIP is a modular monorepo with three execution concerns:

1. **Frontend (static SPA)** — user interface, auth state, upload, progress polling, clip preview/edit/download.
2. **API (FastAPI)** — auth, project CRUD, validation, file ingestion, job creation, secure file serving, health/readiness.
3. **Worker (same codebase, separate process mode)** — claims queued jobs from DB, runs pipeline stages, writes real progress.

The pipeline is isolated under `backend/app/pipeline/` so it can be moved to a dedicated worker host without changing API contracts.

## Components

```text
Browser (React SPA)
  -> HTTPS -> FastAPI (/api/*)
                -> SQLite/Postgres (metadata, jobs, transcript, clips)
                -> Storage root (source videos, rendered clips, temp audio/subtitles)
                -> Job runner (in-process thread or `python -m app.worker`)
                      -> FFprobe (metadata)
                      -> FFmpeg (audio extraction, clip rendering)
                      -> faster-whisper (speech-to-text)
                      -> detector (transcript scoring)
```

## Data model

- `users` — account identity, PBKDF2 password hash.
- `projects` — owner, source metadata, processing settings, status.
- `jobs` — queue record with `kind`, `status`, `stage`, `progress`, `message`, `error`, attempts.
- `transcripts` — stored JSON transcript/segments/words (reused on retries).
- `clips` — selected moments + render/edit settings + output file path.

All project/clip/file access is scoped by `user_id`.

## Job stages (real server-side)

`queued -> preparing_source -> inspecting_video -> extracting_audio -> transcribing -> detecting_clips -> rendering -> finalizing -> completed`

Failures capture error text; retries requeue with attempt count. Stale running jobs are recovered to queued.

## Storage

`storage/users/<user_id>/<project_id>/...` contains source and rendered clips. Temp `.wav/.srt/.part` files are cleaned by TTL. The storage interface is local-disk now but isolated behind `services/storage.py` so it can be replaced by S3-compatible storage.

## Security boundaries

- No shell=True; FFmpeg/FFprobe use argument lists.
- URL ingest validates scheme/port/hostname, resolves DNS, blocks private/loopback/link-local/reserved IPs, blocks credentialed URLs, and rejects redirects to unsafe targets.
- Uploads are extension/size checked and probed with ffprobe before acceptance.
- JWT auth required for project/clip/file endpoints.
- Rate limiting on auth endpoints.
- CORS configured by env.

## Scaling path

- Move `ELVIK_INPROCESS_WORKER=false` and run `python -m app.worker` separately.
- Point `ELVIK_DATABASE_URL` to managed Postgres.
- Replace local storage with object storage + signed URLs.
- Add a real queue/broker only if needed; DB polling is sufficient for small scale.
