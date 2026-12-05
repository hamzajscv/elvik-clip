import type {
  AuthResponse,
  Clip,
  ClipUpdate,
  CreateProjectInput,
  HealthResponse,
  Job,
  JobResponse,
  Project,
  ReadyResponse,
  Transcript,
  User,
} from './types'

const DEFAULT_API_URL = 'http://localhost:8000'
const TOKEN_KEY = 'elvik_clip_token'
export const UNAUTHORIZED_EVENT = 'elvik:unauthorized'

declare global {
  interface Window {
    __ELVIK_CONFIG__?: { apiUrl?: string }
  }
}

function configuredBase(): string {
  let stored: string | null = null
  try { stored = typeof window !== 'undefined' ? localStorage.getItem('elvik_api_url') : null } catch { stored = null }
  const runtime = typeof window !== 'undefined' ? window.__ELVIK_CONFIG__?.apiUrl : undefined
  const value = (stored && stored.trim()) || (runtime && runtime.trim()) || (import.meta.env.VITE_API_URL as string | undefined)
  return (value && value.trim() ? value : DEFAULT_API_URL).replace(/\/+$/, '')
}

export const API_BASE_URL = configuredBase()

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage may be disabled; the session still works in memory */
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly details: unknown

  constructor(status: number, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

function handleUnauthorized(): void {
  setToken(null)
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
  const current = window.location.hash.replace(/^#/, '') || '/'
  if (!current.startsWith('/login') && !current.startsWith('/register')) {
    const returnTo = encodeURIComponent(current)
    window.location.hash = `#/login?returnTo=${returnTo}`
  }
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    try {
      return await response.json()
    } catch {
      return null
    }
  }
  return await response.text()
}

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'string' && body.trim()) return body.slice(0, 300)
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>
    for (const key of ['detail', 'message', 'error']) {
      const value = record[key]
      if (typeof value === 'string' && value.trim()) return value
      if (Array.isArray(value)) {
        const text = value
          .map((item) => (typeof item === 'string' ? item : (item as Record<string, unknown>)?.msg))
          .filter((item): item is string => typeof item === 'string')
          .join(', ')
        if (text) return text
      }
    }
  }
  return fallback
}

async function rawFetch(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
  const headers = new Headers(init.headers)
  const body = init.body
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const isBlob = typeof Blob !== 'undefined' && body instanceof Blob
  if (body && !isForm && !isBlob && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (auth) {
    const token = getToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  let response: Response
  try {
    response = await fetch(apiUrl(path), { ...init, headers })
  } catch (cause) {
    throw new ApiError(0, 'Cannot reach the ELVIK CLIP API. Check your connection and try again.', cause)
  }
  if (response.status === 401 && auth && !path.startsWith('/api/auth/')) {
    handleUnauthorized()
  }
  return response
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const response = await rawFetch(path, init, auth)
  const body = await parseBody(response)
  if (!response.ok) {
    throw new ApiError(response.status, errorMessage(body, `Request failed (${response.status})`), body)
  }
  return body as T
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

/** XHR is used here because it exposes real upload progress via upload.onprogress. */
export function uploadProjectFile(
  projectId: string | number,
  file: File,
  onProgress: (percent: number) => void,
): Promise<Project> {
  return new Promise<Project>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', apiUrl(`/api/projects/${projectId}/upload`))
    const token = getToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onload = () => {
      let body: unknown = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        body = xhr.responseText
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve(body as Project)
        return
      }
      if (xhr.status === 401) handleUnauthorized()
      reject(new ApiError(xhr.status, errorMessage(body, 'Upload failed.'), body))
    }
    xhr.onerror = () => reject(new ApiError(0, 'Upload failed: network error.'))
    xhr.onabort = () => reject(new ApiError(0, 'Upload canceled.'))
    const form = new FormData()
    form.append('file', file, file.name)
    xhr.send(form)
  })
}

/** Authenticated blob fetch for media players (a plain <video src> cannot send Bearer). */
export async function fetchMediaBlob(path: string): Promise<Blob> {
  const response = await rawFetch(path)
  if (!response.ok) {
    const body = await parseBody(response)
    throw new ApiError(response.status, errorMessage(body, 'Could not load media.'), body)
  }
  return await response.blob()
}

function filenameFromDisposition(response: Response, fallback: string): string {
  const header = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header)
  return match ? decodeURIComponent(match[1]) : fallback
}

/** Authenticated download: fetch the bytes, then trigger a local object URL. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const response = await rawFetch(path)
  if (!response.ok) {
    const body = await parseBody(response)
    throw new ApiError(response.status, errorMessage(body, 'Download failed.'), body)
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filenameFromDisposition(response, fallbackName)
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export const api = {
  auth: {
    register: (input: { email: string; password: string; name?: string }) =>
      request<AuthResponse>('/api/auth/register', { method: 'POST', body: jsonBody(input) }, false),
    login: (input: { email: string; password: string }) =>
      request<AuthResponse>('/api/auth/login', { method: 'POST', body: jsonBody(input) }, false),
    me: () => request<User>('/api/auth/me'),
    logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  },
  projects: {
    list: () => request<Project[]>('/api/projects'),
    create: (input: CreateProjectInput) =>
      request<Project>('/api/projects', { method: 'POST', body: jsonBody(input) }),
    get: (id: string | number) => request<Project>(`/api/projects/${id}`),
    update: (id: string | number, input: Partial<CreateProjectInput>) =>
      request<Project>(`/api/projects/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    remove: (id: string | number) => request<{ ok: true }>(`/api/projects/${id}`, { method: 'DELETE' }),
    upload: uploadProjectFile,
    /** Authenticated streaming endpoint for the original uploaded source. */
    sourcePath: (id: string | number) => `/api/projects/${id}/source`,
    process: (id: string | number) => request<JobResponse>(`/api/projects/${id}/process`, { method: 'POST' }),
    retry: (id: string | number) => request<JobResponse>(`/api/projects/${id}/retry`, { method: 'POST' }),
    jobs: (id: string | number) => request<Job[]>(`/api/projects/${id}/jobs`),
    transcript: (id: string | number) => request<Transcript>(`/api/projects/${id}/transcript`),
    clips: (id: string | number) => request<Clip[]>(`/api/projects/${id}/clips`),
  },
  jobs: {
    get: (id: string | number) => request<Job>(`/api/jobs/${id}`),
    cancel: (id: string | number) => request<Job>(`/api/jobs/${id}/cancel`, { method: 'POST' }),
  },
  clips: {
    get: (id: string | number) => request<Clip>(`/api/clips/${id}`),
    update: (id: string | number, input: ClipUpdate) =>
      request<Clip>(`/api/clips/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    render: (id: string | number) => request<JobResponse>(`/api/clips/${id}/render`, { method: 'POST' }),
    downloadPath: (id: string | number) => `/api/clips/${id}/download`,
    srtPath: (id: string | number) => `/api/clips/${id}/subtitles/srt`,
    vttPath: (id: string | number) => `/api/clips/${id}/subtitles/vtt`,
  },
  health: () => request<HealthResponse>('/api/health', {}, false),
  ready: () => request<ReadyResponse>('/api/ready', {}, false),
}
