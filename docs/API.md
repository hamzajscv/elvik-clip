# API

Base URL: `http://localhost:8000` (local). Interactive docs: `/docs`.

## Auth

- `POST /api/auth/register` `{email,password,name}` -> `{access_token, token_type, user}`
- `POST /api/auth/login` `{email,password}` -> same
- `GET /api/auth/me` (Bearer) -> user
- `POST /api/auth/logout` (Bearer) -> `{ok:true}` (client discards JWT)

## Health

- `GET /api/health` — liveness + version + worker-running flag.
- `GET /api/ready` — real checks: DB `SELECT 1`, storage write probe, ffmpeg/ffprobe presence. Returns 503 when not ready.

## Projects

- `GET /api/projects` — list owned projects.
- `POST /api/projects` — create project.
  ```json
  {
    "title":"My video","source_type":"upload|url","source_url":null,
    "rights_confirmed":true,"language":"auto","clip_duration":30,
    "clip_count":5,"aspect_ratio":"original|9:16|1:1|16:9","crop_mode":"original|center|blurred"
  }
  ```
- `GET /api/projects/{id}` — project detail + has_source/has_transcript/clip_total.
- `PATCH /api/projects/{id}` — update settings (blocked while processing).
- `DELETE /api/projects/{id}` — delete project and local files.
- `POST /api/projects/{id}/upload` multipart `file` — validates, probes, stores source.
- `GET /api/projects/{id}/source` — authenticated source stream (for preview).
- `POST /api/projects/{id}/process` — queue processing job (202).
- `POST /api/projects/{id}/retry` — requeue.
- `GET /api/projects/{id}/jobs` — job history.
- `GET /api/projects/{id}/transcript` — stored transcript.
- `GET /api/projects/{id}/clips` — clips.

## Jobs

- `GET /api/jobs/{id}` — status/stage/progress/message/error.
- `POST /api/jobs/{id}/cancel` — cancel queued/running job.

## Clips

- `GET /api/clips/{id}`
- `PATCH /api/clips/{id}` — edit title/start/end/subtitle_text/subtitle_style/aspect/crop/volume/mute/fades.
- `POST /api/clips/{id}/render` — queue re-export `{include_subtitles, burned_subtitles}`.
- `GET /api/clips/{id}/download` — MP4 file.
- `GET /api/clips/{id}/subtitles/srt` — SRT.
- `GET /api/clips/{id}/subtitles/vtt` — VTT.

## Errors

JSON `{ "detail": "..." }`. Common codes: 401 unauth, 403 forbidden, 404 missing/not-owned, 409 conflict, 413 too large, 422 validation/unsafe URL/media, 429 rate/limit, 503 not ready.
