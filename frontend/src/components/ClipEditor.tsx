import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Captions,
  Check,
  Download,
  Film,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  WandSparkles,
} from 'lucide-react'
import { JobCard } from './JobCard'
import { Badge, Button, Card, Checkbox, ErrorAlert, Input, Select, Textarea } from './ui'
import { useJobPoll } from '../hooks/useJobPoll'
import { useMediaUrl } from '../hooks/useMediaUrl'
import { api, downloadFile } from '../lib/api'
import { SUBTITLE_FONTS, formatDuration } from '../lib/config'
import { jobIsTerminal, jobSucceeded, type AspectRatio, type Clip, type ClipUpdate, type ID, type SubtitleStyle } from '../lib/types'

interface EditorDraft {
  title: string
  start: number
  end: number
  subtitle_text: string
  subtitle_style: SubtitleStyle
  aspect_ratio: AspectRatio
  crop_adjust: number
  volume: number
  mute: boolean
  fade_in: number
  fade_out: number
}

function draftFromClip(clip: Clip): EditorDraft {
  const style = clip.subtitle_style ?? {}
  return {
    title: clip.title ?? '',
    start: Number(clip.start ?? 0),
    end: Number(clip.end ?? 0),
    subtitle_text: clip.subtitle_text ?? '',
    subtitle_style: {
      font_family: style.font_family ?? 'Inter, sans-serif',
      font_size: Number(style.font_size ?? 42),
      color: style.color ?? '#FFFFFF',
      outline: Number(style.outline ?? 2),
      outline_color: style.outline_color ?? '#000000',
      background: style.background ?? false,
      background_color: style.background_color ?? '#000000',
      position: style.position ?? 'bottom',
      bold: style.bold ?? false,
      italic: style.italic ?? false,
      rtl: style.rtl ?? false,
    },
    aspect_ratio: clip.aspect_ratio ?? 'original',
    crop_adjust: Number(clip.crop_adjust ?? 50),
    volume: Number(clip.volume ?? 1),
    mute: Boolean(clip.mute ?? false),
    fade_in: Number(clip.fade_in ?? 0),
    fade_out: Number(clip.fade_out ?? 0),
  }
}

function validateDraft(draft: EditorDraft): string | null {
  if (!Number.isFinite(draft.start) || draft.start < 0) return 'Trim start must be zero or greater.'
  if (!Number.isFinite(draft.end) || draft.end <= draft.start) return 'Trim end must be after trim start.'
  if (!Number.isFinite(draft.volume) || draft.volume < 0 || draft.volume > 1) return 'Volume must be between 0 and 1.'
  if (!Number.isFinite(draft.fade_in) || draft.fade_in < 0) return 'Fade-in cannot be negative.'
  if (!Number.isFinite(draft.fade_out) || draft.fade_out < 0) return 'Fade-out cannot be negative.'
  return null
}

export function ClipEditor({
  clip,
  onUpdated,
  onTime,
  seek,
}: {
  clip: Clip
  onUpdated: (clip: Clip) => void
  onTime?: (time: number) => void
  seek?: { time: number; token: number } | null
}) {
  const initial = useMemo(() => draftFromClip(clip), [clip])
  const [draft, setDraft] = useState<EditorDraft>(initial)
  useEffect(() => setDraft(initial), [initial])

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [renderJobId, setRenderJobId] = useState<ID | null>(null)
  const [showSubtitlePanel, setShowSubtitlePanel] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const lastRenderJob = useRef<ID | null>(null)

  const media = useMediaUrl(api.clips.downloadPath(clip.id))
  const renderPoll = useJobPoll(renderJobId)

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial])
  const style = draft.subtitle_style
  const rtl = Boolean(style.rtl)

  useEffect(() => {
    if (!seek || !videoRef.current) return
    const relative = Math.max(0, seek.time - draft.start)
    videoRef.current.currentTime = Math.min(relative, videoRef.current.duration || relative)
  }, [seek?.token, draft.start])

  useEffect(() => {
    const job = renderPoll.job
    if (!job || !jobIsTerminal(job) || lastRenderJob.current === job.id) return
    lastRenderJob.current = job.id
    setNotice(jobSucceeded(job) ? 'Render complete. The clip was refreshed from the server.' : `Render ended: ${job.error ?? job.status}`)
    if (jobSucceeded(job)) {
      void api.clips.get(clip.id).then(onUpdated).catch(() => undefined)
    }
  }, [renderPoll.job, clip.id, onUpdated])

  const patchDraft = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }))
    setNotice(null)
  }

  const patchStyle = <K extends keyof SubtitleStyle>(key: K, value: SubtitleStyle[K]) => {
    setDraft((previous) => ({ ...previous, subtitle_style: { ...previous.subtitle_style, [key]: value } }))
    setNotice(null)
  }

  const handleSave = async () => {
    const validation = validateDraft(draft)
    setError(validation)
    if (validation) return
    setSaving(true)
    setError(null)
    setNotice(null)
    const payload: ClipUpdate = {
      title: draft.title.trim() || `Clip ${clip.id}`,
      start: Number(draft.start),
      end: Number(draft.end),
      subtitle_text: draft.subtitle_text,
      subtitle_style: draft.subtitle_style,
      aspect_ratio: draft.aspect_ratio,
      crop_adjust: Number(draft.crop_adjust),
      volume: Number(draft.volume),
      mute: draft.mute,
      fade_in: Number(draft.fade_in),
      fade_out: Number(draft.fade_out),
    }
    try {
      const updated = await api.clips.update(clip.id, payload)
      onUpdated(updated)
      setNotice('Changes saved to the server.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this clip.')
    } finally {
      setSaving(false)
    }
  }

  const handleDownload = async (kind: 'video' | 'srt' | 'vtt') => {
    setDownloading(kind)
    setError(null)
    try {
      const paths = {
        video: [api.clips.downloadPath(clip.id), `${draft.title || `clip-${clip.id}`}.mp4`],
        srt: [api.clips.srtPath(clip.id), `${draft.title || `clip-${clip.id}`}.srt`],
        vtt: [api.clips.vttPath(clip.id), `${draft.title || `clip-${clip.id}`}.vtt`],
      } as const
      await downloadFile(paths[kind][0], paths[kind][1])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Download failed.')
    } finally {
      setDownloading(null)
    }
  }

  const handleRender = async () => {
    setError(null)
    setNotice(null)
    lastRenderJob.current = null
    try {
      const result = await api.clips.render(clip.id)
      setRenderJobId(result.job_id)
      setNotice('Render job started. Progress is polled from the server.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start the render.')
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-3">
          <Film className="h-5 w-5 text-gold" aria-hidden="true" />
          <div>
            <h3 className="font-display text-lg font-semibold">{clip.title || `Clip #${String(clip.id).slice(0, 8)}`}</h3>
            <p className="text-[11px] text-muted">
              {formatDuration(draft.start)} – {formatDuration(draft.end)}
              {draft.aspect_ratio !== 'original' ? ` · ${draft.aspect_ratio}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clip.status && <Badge tone={clip.status.toLowerCase().includes('fail') ? 'danger' : 'neutral'}>{clip.status}</Badge>}
          {dirty && <Badge tone="warning">Unsaved changes</Badge>}
          <Button variant="secondary" size="sm" loading={downloading === 'video'} onClick={() => void handleDownload('video')}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> MP4
          </Button>
        </div>
      </div>

      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-line bg-black">
            {media.loading && (
              <div className="flex h-56 items-center justify-center gap-2 text-xs text-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading clip…
              </div>
            )}
            {media.error && <div className="p-4"><ErrorAlert message={media.error} /></div>}
            {media.url && (
              <video
                ref={videoRef}
                src={media.url}
                controls
                playsInline
                preload="metadata"
                className="max-h-[440px] w-full bg-black"
                onTimeUpdate={(event) => onTime?.(event.currentTarget.currentTime)}
                aria-label={`Preview of ${clip.title || 'clip'}`}
              />
            )}
          </div>

          <div className="rounded-xl border border-line bg-black/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="label mb-0 flex items-center gap-2"><Captions className="h-3.5 w-3.5 text-gold" aria-hidden="true" /> Subtitle preview</p>
              <Button variant="ghost" size="sm" onClick={() => setShowSubtitlePanel((value) => !value)} aria-expanded={showSubtitlePanel}>
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Style
              </Button>
            </div>
            <div
              dir={rtl ? 'rtl' : 'ltr'}
              className={`mt-4 flex min-h-[84px] justify-center rounded-lg bg-gradient-to-b from-[#161614] to-black p-4 text-center ${
                style.position === 'top' ? 'items-start' : style.position === 'center' ? 'items-center' : 'items-end'
              }`}
              style={{
                fontFamily: style.font_family,
                fontSize: `${Math.max(12, Math.min(72, Number(style.font_size ?? 42)))}px`,
                color: style.color,
                backgroundColor: style.background ? style.background_color : undefined,
                fontWeight: style.bold ? 700 : 400,
                fontStyle: style.italic ? 'italic' : 'normal',
                textShadow: Number(style.outline ?? 0) > 0
                  ? `-1px 0 ${style.outline_color}, 1px 0 ${style.outline_color}, 0 -1px ${style.outline_color}, 0 1px ${style.outline_color}`
                  : undefined,
              }}
            >
              <span>{draft.subtitle_text || 'Subtitle text appears here.'}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={downloading === 'srt'} onClick={() => void handleDownload('srt')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download SRT
            </Button>
            <Button variant="secondary" size="sm" loading={downloading === 'vtt'} onClick={() => void handleDownload('vtt')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download VTT
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          {error && <ErrorAlert message={error} />}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200" role="status">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
            </div>
          )}

          <Input label="Clip title" value={draft.title} maxLength={120} onChange={(event) => patchDraft('title', event.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Trim start (s)" type="number" min={0} step={0.1} value={draft.start} onChange={(event) => patchDraft('start', Number(event.target.value))} />
            <Input label="Trim end (s)" type="number" min={0} step={0.1} value={draft.end} onChange={(event) => patchDraft('end', Number(event.target.value))} />
          </div>

          <Textarea
            label="Subtitle text"
            dir={rtl ? 'rtl' : 'ltr'}
            value={draft.subtitle_text}
            onChange={(event) => patchDraft('subtitle_text', event.target.value)}
            placeholder="Write or paste the subtitle text for this clip…"
            rows={4}
          />

          {showSubtitlePanel && (
            <div className="space-y-4 rounded-xl border border-line bg-black/20 p-4">
              <p className="label mb-0">Subtitle style</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Font"
                  options={SUBTITLE_FONTS}
                  value={style.font_family ?? 'Inter, sans-serif'}
                  onChange={(event) => patchStyle('font_family', event.target.value)}
                />
                <Input label="Size (px)" type="number" min={12} max={72} value={style.font_size ?? 42} onChange={(event) => patchStyle('font_size', Number(event.target.value))} />
                <Input label="Text color" type="color" value={style.color ?? '#FFFFFF'} onChange={(event) => patchStyle('color', event.target.value)} className="h-11 p-1" />
                <Input label="Outline color" type="color" value={style.outline_color ?? '#000000'} onChange={(event) => patchStyle('outline_color', event.target.value)} className="h-11 p-1" />
                <Input label="Outline width" type="number" min={0} max={10} value={style.outline ?? 2} onChange={(event) => patchStyle('outline', Number(event.target.value))} />
                <Select
                  label="Position"
                  options={[{ value: 'top', label: 'Top' }, { value: 'center', label: 'Center' }, { value: 'bottom', label: 'Bottom' }]}
                  value={style.position ?? 'bottom'}
                  onChange={(event) => patchStyle('position', event.target.value as SubtitleStyle['position'])}
                />
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-3">
                <Checkbox id={`bg-${clip.id}`} label="Background" checked={Boolean(style.background)} onChange={(event) => patchStyle('background', event.target.checked)} />
                <Checkbox id={`bold-${clip.id}`} label="Bold" checked={Boolean(style.bold)} onChange={(event) => patchStyle('bold', event.target.checked)} />
                <Checkbox id={`italic-${clip.id}`} label="Italic" checked={Boolean(style.italic)} onChange={(event) => patchStyle('italic', event.target.checked)} />
                <Checkbox id={`rtl-${clip.id}`} label="RTL (Arabic)" checked={Boolean(style.rtl)} onChange={(event) => patchStyle('rtl', event.target.checked)} />
              </div>
              {style.background && (
                <Input label="Background color" type="color" value={style.background_color ?? '#000000'} onChange={(event) => patchStyle('background_color', event.target.value)} className="h-11 w-28 p-1" />
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Aspect ratio"
              options={['original', '9:16', '1:1', '16:9'].map((value) => ({ value, label: value }))}
              value={draft.aspect_ratio}
              onChange={(event) => patchDraft('aspect_ratio', event.target.value as AspectRatio)}
            />
            <div>
              <label className="label" htmlFor={`crop-${clip.id}`}>Crop adjustment</label>
              <input
                id={`crop-${clip.id}`}
                type="range"
                min={0}
                max={100}
                value={draft.crop_adjust}
                onChange={(event) => patchDraft('crop_adjust', Number(event.target.value))}
                className="mt-3 w-full accent-gold"
              />
              <p className="mt-1 text-[11px] text-muted">{Math.round(draft.crop_adjust)} / 100</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`volume-${clip.id}`}>Volume</label>
              <input
                id={`volume-${clip.id}`}
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.volume}
                onChange={(event) => patchDraft('volume', Number(event.target.value))}
                className="mt-3 w-full accent-gold"
              />
              <p className="mt-1 text-[11px] text-muted">{Math.round(draft.volume * 100)}%</p>
            </div>
            <Checkbox id={`mute-${clip.id}`} label="Mute audio" checked={draft.mute} onChange={(event) => patchDraft('mute', event.target.checked)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Fade in (s)" type="number" min={0} step={0.1} value={draft.fade_in} onChange={(event) => patchDraft('fade_in', Number(event.target.value))} />
            <Input label="Fade out (s)" type="number" min={0} step={0.1} value={draft.fade_out} onChange={(event) => patchDraft('fade_out', Number(event.target.value))} />
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button onClick={() => void handleSave()} loading={saving} disabled={!dirty && !error}>
              <Check className="h-4 w-4" aria-hidden="true" /> Save changes
            </Button>
            <Button variant="secondary" onClick={() => void handleRender()} loading={renderJobId != null && !renderPoll.job}>
              <WandSparkles className="h-4 w-4" aria-hidden="true" /> Export / re-render
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(initial)} disabled={!dirty}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Discard
            </Button>
          </div>

          {renderPoll.job && (
            <div className="space-y-3">
              <JobCard job={renderPoll.job} onChanged={() => void api.clips.get(clip.id).then(onUpdated).catch(() => undefined)} compact />
              {renderPoll.error && <ErrorAlert message={renderPoll.error} />}
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
