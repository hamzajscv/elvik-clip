export type ID = string | number

export interface User {
  id: ID
  email: string
  name?: string | null
  created_at?: string
  is_active?: boolean
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export type SourceType = 'upload' | 'url'
export type AspectRatio = 'original' | '9:16' | '1:1' | '16:9'
export type CropMode = 'original' | 'center' | 'blurred'
export type LanguageCode = string

export interface GenerationSettings {
  language: LanguageCode
  clip_duration: number
  clip_count: number
  aspect_ratio: AspectRatio
  crop_mode: CropMode
}

export interface CreateProjectInput extends GenerationSettings {
  title: string
  source_type: SourceType
  source_url?: string
  rights_confirmed: boolean
}

export interface ProbeStream {
  index?: number
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  duration?: string | number
  bit_rate?: string | number
  r_frame_rate?: string
  tags?: Record<string, string>
}

export interface ProbeData {
  format?: {
    filename?: string
    format_name?: string
    duration?: string | number
    size?: string | number
    bit_rate?: string | number
    tags?: Record<string, string>
  }
  streams?: ProbeStream[]
}

export interface Project extends Partial<GenerationSettings> {
  id: ID
  title: string
  source_type: SourceType
  source_url?: string | null
  source_filename?: string | null
  rights_confirmed?: boolean
  status?: string
  probe?: ProbeData | null
  probe_data?: ProbeData | null
  created_at?: string
  updated_at?: string
  clip_count?: number
  [key: string]: unknown
}

export interface SubtitleStyle {
  font_family?: string
  font_size?: number
  color?: string
  outline?: number
  outline_color?: string
  background?: boolean
  background_color?: string
  position?: 'top' | 'center' | 'bottom'
  bold?: boolean
  italic?: boolean
  rtl?: boolean
  [key: string]: unknown
}

export interface Clip {
  id: ID
  project_id: ID
  title?: string
  start?: number
  end?: number
  duration?: number
  subtitle_text?: string | null
  subtitle_style?: SubtitleStyle | null
  aspect_ratio?: AspectRatio | null
  crop_adjust?: number | null
  volume?: number | null
  mute?: boolean | null
  fade_in?: number | null
  fade_out?: number | null
  status?: string
  file_size?: number | null
  file_size_bytes?: number | null
  created_at?: string
  [key: string]: unknown
}

export interface ClipUpdate {
  title?: string
  start?: number
  end?: number
  subtitle_text?: string
  subtitle_style?: SubtitleStyle
  aspect_ratio?: AspectRatio
  crop_adjust?: number
  volume?: number
  mute?: boolean
  fade_in?: number
  fade_out?: number
}

export interface Job {
  id: ID
  project_id: ID
  stage: string
  status: string
  progress: number
  message?: string | null
  error?: string | null
  attempts?: number
  created_at?: string
  updated_at?: string
  clip_id?: ID | null
}

export interface JobResponse {
  job_id: ID
  [key: string]: unknown
}

export interface TranscriptWord {
  word?: string
  text?: string
  start: number
  end: number
  confidence?: number
}

export interface TranscriptSegment {
  id: ID | string
  start: number
  end: number
  text: string
  words?: TranscriptWord[]
}

export interface Transcript {
  language: string
  segments: TranscriptSegment[]
  text: string
}

export interface HealthResponse {
  status: string
  [key: string]: unknown
}

export interface ReadyResponse {
  status: string
  [key: string]: unknown
}

/** Draft shared between the landing form and the generator. */
export interface SourceDraft extends GenerationSettings {
  source_type: SourceType
  source_url: string
  title: string
  rights_confirmed: boolean
  file?: File
}

export function getProbe(project: Project | null | undefined): ProbeData | undefined {
  return project?.probe ?? project?.probe_data ?? undefined
}

export function jobIsTerminal(job: Job): boolean {
  const status = job.status.toLowerCase()
  return ['completed', 'complete', 'succeeded', 'success', 'failed', 'error', 'canceled', 'cancelled'].includes(status)
}

export function jobSucceeded(job: Job): boolean {
  const status = job.status.toLowerCase()
  return ['completed', 'complete', 'succeeded', 'success'].includes(status)
}

export function jobProgress(job: Job): number {
  const value = Number(job.progress)
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value <= 1 && value > 0 ? value * 100 : value))
}
