import type { LanguageCode } from './types'

/**
 * Initial-release defaults. Keep these in sync with the backend's free-tier
 * configuration. There are no paid tiers and no payment flow in this release.
 */
export const FREE_LIMITS = {
  maxUploadBytes: 500 * 1024 * 1024,
  maxClipsPerProject: 10,
  minClipDurationSeconds: 5,
  maxClipDurationSeconds: 90,
  maxSourceMinutes: 120,
  acceptedFormats: ['MP4', 'MOV', 'WEBM', 'MKV', 'MP3', 'WAV', 'M4A'],
} as const

export const CLIP_DURATION_PRESETS = [15, 30, 45, 60, 90] as const

export const LANGUAGES: { value: LanguageCode; label: string }[] = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'Arabic (العربية)' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'hi', label: 'Hindi' },
  { value: 'tr', label: 'Turkish' },
]

export const SUBTITLE_FONTS = [
  { value: 'Inter, sans-serif', label: 'Inter' },
  { value: 'Space Grotesk, sans-serif', label: 'Space Grotesk' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Noto Naskh Arabic", serif', label: 'Noto Naskh Arabic' },
]

export const GITHUB_ISSUES_URL =
  (import.meta.env.VITE_GITHUB_ISSUES_URL as string | undefined) ??
  'https://github.com/elvik/elvik-clip/issues'

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}
