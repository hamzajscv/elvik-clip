import { useRef, useState, type DragEvent } from 'react'
import { FileVideo, Link2, UploadCloud } from 'lucide-react'
import { Checkbox, Input, Select } from './ui'
import { CLIP_DURATION_PRESETS, FREE_LIMITS, LANGUAGES, formatBytes } from '../lib/config'
import type { AspectRatio, SourceDraft, SourceType } from '../lib/types'

export type DraftErrors = Partial<Record<keyof SourceDraft | 'form', string>>

export function defaultDraft(): SourceDraft {
  return {
    source_type: 'url',
    source_url: '',
    title: '',
    rights_confirmed: false,
    language: 'auto',
    clip_duration: 30,
    clip_count: 3,
    aspect_ratio: '9:16',
    crop_mode: 'center',
  }
}

export function validateDraft(draft: SourceDraft): DraftErrors {
  const errors: DraftErrors = {}
  if (draft.source_type === 'url') {
    const value = draft.source_url.trim()
    if (!value) {
      errors.source_url = 'Enter the URL of a video you have the rights to use.'
    } else {
      try {
        const parsed = new URL(value)
        if (!['http:', 'https:'].includes(parsed.protocol)) errors.source_url = 'Use an http(s) URL.'
      } catch {
        errors.source_url = 'That does not look like a valid URL.'
      }
    }
  } else if (!draft.file) {
    errors.file = 'Choose a video or audio file to upload.'
  }
  if (!draft.rights_confirmed) errors.rights_confirmed = 'You must confirm you have the rights to this video.'
  if (!draft.clip_duration || draft.clip_duration < FREE_LIMITS.minClipDurationSeconds) {
    errors.clip_duration = `Minimum clip length is ${FREE_LIMITS.minClipDurationSeconds} seconds.`
  }
  if (draft.clip_duration > FREE_LIMITS.maxClipDurationSeconds) {
    errors.clip_duration = `Maximum clip length in the free tier is ${FREE_LIMITS.maxClipDurationSeconds} seconds.`
  }
  if (!Number.isInteger(draft.clip_count) || draft.clip_count < 1 || draft.clip_count > FREE_LIMITS.maxClipsPerProject) {
    errors.clip_count = `Choose between 1 and ${FREE_LIMITS.maxClipsPerProject} clips.`
  }
  if (draft.file && draft.file.size > FREE_LIMITS.maxUploadBytes) {
    errors.file = `File exceeds the ${formatBytes(FREE_LIMITS.maxUploadBytes)} free-tier limit.`
  }
  return errors
}

interface SourceFieldsProps {
  draft: SourceDraft
  onChange: (patch: Partial<SourceDraft>) => void
  errors?: DraftErrors
  /** Generator allows keeping the original frame size; landing focuses on social ratios. */
  allowOriginalAspect?: boolean
  disabled?: boolean
  compact?: boolean
}

export function SourceFields({
  draft,
  onChange,
  errors = {},
  allowOriginalAspect = false,
  disabled = false,
  compact = false,
}: SourceFieldsProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const acceptFile = (file: File | undefined) => {
    if (file) onChange({ file, title: draft.title || file.name.replace(/\.[^.]+$/, '') })
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    acceptFile(event.dataTransfer.files[0])
  }

  const aspectOptions: { value: string; label: string }[] = [
    ...(allowOriginalAspect ? [{ value: 'original', label: 'Original' }] : []),
    { value: '9:16', label: '9:16 · Vertical' },
    { value: '1:1', label: '1:1 · Square' },
    { value: '16:9', label: '16:9 · Landscape' },
  ]

  const isPreset = CLIP_DURATION_PRESETS.some((value) => value === draft.clip_duration)

  return (
    <div className={compact ? 'space-y-5' : 'space-y-7'}>
      <div>
        <span className="label">Video source</span>
        <div className="mb-4 inline-flex rounded-xl border border-line bg-[#0e0e0d] p-1" role="group" aria-label="Source type">
          {(
            [
              { value: 'url', label: 'Paste a URL', icon: Link2 },
              { value: 'upload', label: 'Upload a file', icon: UploadCloud },
            ] as { value: SourceType; label: string; icon: typeof Link2 }[]
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ source_type: option.value })}
              aria-pressed={draft.source_type === option.value}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                draft.source_type === option.value
                  ? 'bg-gold text-black'
                  : 'text-muted hover:text-white disabled:opacity-50'
              }`}
            >
              <option.icon className="h-3.5 w-3.5" aria-hidden="true" />
              {option.label}
            </button>
          ))}
        </div>

        {draft.source_type === 'url' ? (
          <Input
            label="Video URL"
            type="url"
            inputMode="url"
            placeholder="https://example.com/my-long-video"
            value={draft.source_url}
            onChange={(event) => onChange({ source_url: event.target.value })}
            error={errors.source_url}
            disabled={disabled}
            autoComplete="url"
          />
        ) : (
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="video/*,audio/*"
              className="sr-only"
              onChange={(event) => acceptFile(event.target.files?.[0])}
              aria-label="Choose a video or audio file"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault()
                if (!disabled) setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-7 text-center transition ${
                dragging ? 'border-gold bg-gold/[0.06]' : 'border-line hover:border-gold/50'
              } ${errors.file ? 'border-red-500/60' : ''}`}
              aria-label="Upload video: click to browse or drop a file"
            >
              {draft.file ? (
                <>
                  <FileVideo className="h-6 w-6 text-gold" aria-hidden="true" />
                  <span className="text-sm font-medium text-white">{draft.file.name}</span>
                  <span className="text-xs text-muted">{formatBytes(draft.file.size)} · click to replace</span>
                </>
              ) : (
                <>
                  <UploadCloud className="h-6 w-6 text-gold" aria-hidden="true" />
                  <span className="text-sm font-medium text-white">Drop your video here or click to browse</span>
                  <span className="text-xs text-muted">
                    {FREE_LIMITS.acceptedFormats.join(', ')} · up to {formatBytes(FREE_LIMITS.maxUploadBytes)}
                  </span>
                </>
              )}
            </button>
            {errors.file && (
              <p className="mt-1.5 text-xs text-red-400" role="alert">
                {errors.file}
              </p>
            )}
          </div>
        )}
      </div>

      <Checkbox
        id="rights-confirmation"
        label="I confirm I own this content or have permission to process it."
        description="We only process videos you are authorized to edit."
        checked={draft.rights_confirmed}
        onChange={(event) => onChange({ rights_confirmed: event.target.checked })}
        disabled={disabled}
        aria-invalid={Boolean(errors.rights_confirmed) || undefined}
      />
      {errors.rights_confirmed && (
        <p className="-mt-5 text-xs text-red-400" role="alert">
          {errors.rights_confirmed}
        </p>
      )}

      <div className={compact ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-5 sm:grid-cols-2'}>
        <Select
          label="Content language"
          options={LANGUAGES}
          value={draft.language}
          onChange={(event) => onChange({ language: event.target.value })}
          disabled={disabled}
        />
        <Input
          label="Project title (optional)"
          placeholder="e.g. Weekly recap"
          value={draft.title}
          maxLength={120}
          onChange={(event) => onChange({ title: event.target.value })}
          disabled={disabled}
        />
      </div>

      <div className={compact ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-5 sm:grid-cols-2'}>
        <div>
          <span className="label">Clip duration</span>
          <div className="grid grid-cols-3 gap-2">
            {CLIP_DURATION_PRESETS.map((seconds) => (
              <button
                key={seconds}
                type="button"
                disabled={disabled}
                aria-pressed={draft.clip_duration === seconds}
                onClick={() => onChange({ clip_duration: seconds })}
                className={`h-10 rounded-lg border text-xs font-semibold transition ${
                  draft.clip_duration === seconds
                    ? 'border-gold bg-gold/10 text-gold'
                    : 'border-line text-muted hover:border-gold/40 hover:text-white'
                }`}
              >
                {seconds}s
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              aria-pressed={!isPreset}
              onClick={() => onChange({ clip_duration: 45 })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                !isPreset ? 'border-gold text-gold' : 'border-line text-muted hover:text-white'
              }`}
            >
              Custom
            </button>
            <input
              type="number"
              min={FREE_LIMITS.minClipDurationSeconds}
              max={FREE_LIMITS.maxClipDurationSeconds}
              value={draft.clip_duration}
              disabled={disabled}
              onChange={(event) => onChange({ clip_duration: Number(event.target.value) })}
              aria-label="Custom clip duration in seconds"
              className={`field h-10 w-24 ${errors.clip_duration ? 'field-error' : ''}`}
            />
            <span className="text-xs text-muted">seconds</span>
          </div>
          {errors.clip_duration && (
            <p className="mt-1.5 text-xs text-red-400" role="alert">
              {errors.clip_duration}
            </p>
          )}
        </div>

        <div className="space-y-4">
          <Input
            label="Number of clips"
            type="number"
            min={1}
            max={FREE_LIMITS.maxClipsPerProject}
            value={draft.clip_count}
            disabled={disabled}
            onChange={(event) => onChange({ clip_count: Number(event.target.value) })}
            error={errors.clip_count}
            hint={`Up to ${FREE_LIMITS.maxClipsPerProject} clips per project in the free tier.`}
          />
          <Select
            label="Crop mode"
            options={[
              { value: 'original', label: 'Original · no crop' },
              { value: 'center', label: 'Center · smart focus' },
              { value: 'blurred', label: 'Blurred background' },
            ]}
            value={draft.crop_mode}
            disabled={disabled}
            onChange={(event) => onChange({ crop_mode: event.target.value as SourceDraft['crop_mode'] })}
          />
        </div>
      </div>

      <div>
        <span className="label">Aspect ratio</span>
        <div className="flex flex-wrap gap-2">
          {aspectOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={draft.aspect_ratio === option.value}
              onClick={() => onChange({ aspect_ratio: option.value as AspectRatio })}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                draft.aspect_ratio === option.value
                  ? 'border-gold bg-gold/10 text-gold'
                  : 'border-line text-muted hover:border-gold/40 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
