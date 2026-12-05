# Testing

## Automated backend tests (real)

Run from `elvik-clip/`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

Covers: health/readiness, auth (register/login/me/logout, hashing), project CRUD, upload validation, URL SSRF/unsupported-host validation, ownership isolation, job queue/retry/cancel/failure, storage traversal/cleanup, pipeline probe/detect/subtitles/render.

## Real end-to-end local processing test (executed)

Prereq: backend running locally, FFmpeg installed.

```powershell
# create a real speech test video (Windows TTS used in this environment)
# then:
.\.venv\Scripts\python.exe scripts/e2e_local.py --url http://127.0.0.1:8000 --video storage/test_assets/elvik_test.mp4
```

The E2E script performs: health+ready, register, create project, upload real video, queue processing, poll real job stages until success, verify transcript text/segments/word timestamps, verify clip candidates, download rendered MP4 and probe it with ffprobe, download SRT/VTT, reopen project and confirm persisted results, edit clip and re-render.

## Frontend

```powershell
cd frontend
npm run build
```

Production Vite build + TypeScript check (`tsc -b`) must pass.

## Production smoke (after deployment)

```powershell
Invoke-WebRequest https://hamzajscv.github.io/elvik-clip/
Invoke-WebRequest https://hamzajscv.github.io/elvik-clip/#/features
```

Backend smoke when deployed:
```powershell
Invoke-WebRequest https://<backend>/api/health
Invoke-WebRequest https://<backend>/api/ready
```

## Not faked

- Tests not run are not marked passed.
- The cloud full-pipeline E2E is BLOCKED if no suitable free backend host is deployed.
