# ELVIK CLIP — frontend

React + TypeScript + Vite + Tailwind CSS v3 frontend for ELVIK CLIP ("Turn long videos into short, engaging clips automatically").

## Requirements

- Node.js 18+ (verified with Node 24)
- The ELVIK CLIP API running at the URL given by `VITE_API_URL`

## Install & build

On Windows, `npm.ps1` may be blocked by the execution policy. Use `cmd /c npm`:

```powershell
cd C:\Users\Administrator\Desktop\clip\elvik-clip\frontend
cmd /c npm install
cmd /c npm run dev      # local development at http://localhost:5173
cmd /c npm run build    # type-check + production bundle in dist/
cmd /c npm run preview  # serve the built bundle locally
```

On other shells, plain `npm install` / `npm run build` work as usual.

## Environment variables

Create `.env.local` (or set them in your CI/build environment):

```dotenv
# Base URL of the API, without a trailing slash. Baked into the bundle at build time.
VITE_API_URL=http://localhost:8000

# Public GitHub issues URL used by the Contact page and footer.
VITE_GITHUB_ISSUES_URL=https://github.com/<owner>/<repo>/issues
```

Both variables have defaults (`http://localhost:8000` and `https://github.com/elvik/elvik-clip/issues`). Set `VITE_GITHUB_ISSUES_URL` to the real repository before deploying; it is only used for links, never for sending data.

For local development, Vite proxies `/api` to `http://localhost:8000` as a convenience. The typed client calls `VITE_API_URL` directly, so the proxy is optional. The app uses `HashRouter`, so deep links such as `#/projects/42` work on GitHub Pages without server rewrites, and `base: './'` makes relative asset paths portable.

## Routes

Public: `/`, `/features`, `/how-it-works`, `/pricing`, `/about`, `/contact`, `/privacy`, `/terms`, `/login`, `/register`, `*` (404).
Protected (bearer token in `localStorage`, redirect to login on 401): `/generator`, `/dashboard`, `/projects/:id`.

## API integration notes

- `src/lib/api.ts` is the single typed client. It sends `Authorization: Bearer <token>` from `localStorage`, parses structured API errors, and redirects to `#/login?returnTo=...` on 401.
- Uploads use `XMLHttpRequest` so `upload.onprogress` reports real progress, then `POST /api/projects/:id/upload` returns probe metadata.
- Video playback and file downloads fetch authenticated blobs (`useMediaUrl`, `downloadFile`), since a plain `<video src>` or anchor cannot send a Bearer header.
- The original uploaded source is previewed from `GET /api/projects/:id/source` as a blob.
- Job status is polled from `GET /api/jobs/:id` until a terminal state; queued/running jobs can be canceled with `POST /api/jobs/:id/cancel`. Failed project jobs offer a retry via `POST /api/projects/:id/retry`.
- Clip edits call `PATCH /api/clips/:id`, and `POST /api/clips/:id/render` starts a render job that is polled and shown inline.

## Initial-release limits

Free tier, no payment flow. Current defaults live in `src/lib/config.ts`: 500 MB per upload, 10 clips per project, 5–90 second clips, 120-minute sources, common video/audio formats. The backend enforces the authoritative limits and reports validation errors to the UI.

## Known limitations

- Contact form does not email anyone: no mail backend exists in the initial release. It validates input, displays that fact explicitly, and opens a prefilled GitHub issue instead.
- Dashboard "storage usage" is an estimate from file sizes returned by the API; there is no account storage endpoint.
- Account deletion and password change are not available because the API has no endpoints for them.
- Subtitle styling is saved through the API; actual burned-in rendering depends on the backend render job.
