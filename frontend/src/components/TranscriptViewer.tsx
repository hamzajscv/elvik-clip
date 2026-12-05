import { useMemo, useState } from 'react'
import { Languages } from 'lucide-react'
import { EmptyState, Input } from './ui'
import { formatDuration } from '../lib/config'
import type { Transcript, TranscriptSegment } from '../lib/types'

function isRtlText(value: string, language: string): boolean {
  if (['ar', 'he', 'fa', 'ur'].includes(language.toLowerCase().split('-')[0])) return true
  return /[\u0590-\u08FF]/.test(value)
}

export function TranscriptViewer({
  transcript,
  currentTime,
  selectedClipTitle,
  onSeek,
}: {
  transcript: Transcript | null
  currentTime: number
  selectedClipTitle?: string
  onSeek?: (time: number) => void
}) {
  const [query, setQuery] = useState('')

  const segments = useMemo(() => {
    if (!transcript) return []
    const needle = query.trim().toLowerCase()
    if (!needle) return transcript.segments
    return transcript.segments.filter((segment) => segment.text.toLowerCase().includes(needle))
  }, [transcript, query])

  if (!transcript) {
    return (
      <EmptyState
        icon={<Languages className="h-7 w-7" />}
        title="No transcript available yet"
        description="The transcript appears here once the processing pipeline has transcribed your source."
      />
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Languages className="h-4 w-4 text-gold" aria-hidden="true" />
          Detected language: <span className="font-medium text-white">{transcript.language || 'unknown'}</span>
          {selectedClipTitle && (
            <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10px]">
              seeking in: <span className="text-gold">{selectedClipTitle}</span>
            </span>
          )}
        </div>
        <div className="w-full sm:w-64">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search transcript…"
            aria-label="Search transcript"
            className="h-9 py-1.5 text-xs"
          />
        </div>
      </div>

      {segments.length === 0 ? (
        <p className="rounded-xl border border-line p-5 text-sm text-muted">No segments match “{query}”.</p>
      ) : (
        <ol className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
          {segments.map((segment: TranscriptSegment) => {
            const rtl = isRtlText(segment.text, transcript.language)
            const active = currentTime >= segment.start && currentTime <= segment.end
            return (
              <li key={String(segment.id)}>
                <button
                  type="button"
                  onClick={() => onSeek?.(segment.start)}
                  disabled={!onSeek}
                  className={`flex w-full gap-3 rounded-xl border p-3 text-left transition ${
                    active ? 'border-gold/60 bg-gold/[0.07]' : 'border-line/80 bg-black/20 hover:border-gold/30'
                  }`}
                  aria-label={`Jump to ${formatDuration(segment.start)}: ${segment.text}`}
                >
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-gold">
                    {formatDuration(segment.start)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span dir={rtl ? 'rtl' : 'ltr'} className="block text-sm leading-relaxed text-white/90">
                      {segment.words && segment.words.length > 0 ? (
                        segment.words.map((word, index) => {
                          const text = word.word ?? word.text ?? ''
                          const wordActive = currentTime >= word.start && currentTime <= word.end
                          return (
                            <span
                              key={`${segment.id}-${index}`}
                              dir={isRtlText(text, transcript.language) ? 'rtl' : 'ltr'}
                              title={`${formatDuration(word.start)} – ${formatDuration(word.end)}`}
                              className={`mx-0.5 inline-block rounded px-0.5 transition-colors ${
                                wordActive ? 'bg-gold text-black' : active ? 'bg-white/[0.08]' : ''
                              }`}
                            >
                              {text}
                            </span>
                          )
                        })
                      ) : (
                        textOrPlaceholder(segment.text, active)
                      )}
                    </span>
                    <span className="mt-1 block text-[10px] text-[#6e6e68]">
                      ends {formatDuration(segment.end)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <p className="mt-4 text-[11px] text-muted">
        Click a segment to seek the selected clip. Word highlights follow playback when timing data is available.
      </p>
    </div>
  )
}

function textOrPlaceholder(text: string, active: boolean) {
  return <span className={active ? 'text-white' : ''}>{text}</span>
}
