import { Film, Info, AudioLines } from 'lucide-react'
import { formatBytes, formatDuration } from '../lib/config'
import { getProbe, type Project } from '../lib/types'

function toNumber(value: string | number | undefined): number | undefined {
  if (value == null) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Shows ffprobe-derived metadata returned by the API after upload/probe. */
export function ProbeSummary({ project }: { project: Project }) {
  const probe = getProbe(project)
  if (!probe) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[#0e0e0d] p-4 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
        Media metadata is not available yet. It appears here as soon as the server finishes probing the source.
      </div>
    )
  }

  const duration = toNumber(probe.format?.duration)
  const size = toNumber(probe.format?.size)
  const video = probe.streams?.find((stream) => stream.codec_type === 'video')
  const audio = probe.streams?.find((stream) => stream.codec_type === 'audio')

  return (
    <div className="rounded-xl border border-line bg-[#0e0e0d] p-4">
      <p className="label mb-3">Source metadata · server probe</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Duration', value: duration != null ? formatDuration(duration) : '—' },
          { label: 'File size', value: size != null ? formatBytes(size) : '—' },
          { label: 'Video', value: video ? `${video.width ?? '?'}×${video.height ?? '?'} · ${video.codec_name ?? 'unknown'}` : '—' },
          { label: 'Audio', value: audio ? (audio.codec_name ?? 'unknown') : '—' },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-line/70 bg-black/20 p-3">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted">{item.label}</p>
            <p className="mt-1 truncate font-display text-sm font-semibold text-white">{item.value}</p>
          </div>
        ))}
      </div>
      {(video || audio) && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted">
          {video && <span className="inline-flex items-center gap-1.5"><Film className="h-3.5 w-3.5 text-gold" aria-hidden="true" />{video.codec_type}: {video.r_frame_rate ?? '—'} fps</span>}
          {audio && <span className="inline-flex items-center gap-1.5"><AudioLines className="h-3.5 w-3.5 text-gold" aria-hidden="true" />audio channels available</span>}
        </div>
      )}
    </div>
  )
}
