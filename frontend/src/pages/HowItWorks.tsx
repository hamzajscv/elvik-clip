import { Link } from 'react-router-dom'
import { ArrowRight, Check, CircleDot, FileUp, ListVideo, Settings2, SlidersHorizontal } from 'lucide-react'
import { Card, PageHeader } from '../components/ui'
import { FREE_LIMITS, formatBytes } from '../lib/config'

const walkthrough = [
  {
    icon: FileUp,
    title: '1. Add the source',
    detail:
      'The generator accepts a URL or a file drop. For uploads, a project is created first, the file is sent with a real progress meter, and the server probes the media for duration, streams and format.',
    points: ['Rights confirmation is required', `Up to ${formatBytes(FREE_LIMITS.maxUploadBytes)} per upload`],
  },
  {
    icon: Settings2,
    title: '2. Choose the settings',
    detail:
      'Pick the language, clip length, clip count, aspect ratio and crop mode. Settings are saved with the project before processing begins.',
    points: ['15–90 seconds or custom', '9:16, 1:1, 16:9'],
  },
  {
    icon: ListVideo,
    title: '3. Start the job',
    detail:
      'Submitting creates a processing job. The project page polls the job until it reaches a terminal state, showing stage, progress and any error with a retry action.',
    points: ['Server-side stage & progress', 'Retry failed jobs'],
  },
  {
    icon: SlidersHorizontal,
    title: '4. Edit and export',
    detail:
      'Open clips one by one. Read the transcript, adjust trim points, edit subtitle text and style, change framing and audio, save, render and download.',
    points: ['MP4, SRT and VTT downloads', 'Per-clip render jobs'],
  },
]

export function HowItWorks() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="How it works"
        title="From a long recording to a queue of finished clips."
        description="Four explicit steps. No hidden hand-off: you can see what the service is doing at every stage."
      >
        <Link to="/generator" className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-black hover:bg-goldsoft">
          Open the generator <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </PageHeader>

      <div className="relative space-y-6 border-l border-line pl-6 sm:pl-10">
        {walkthrough.map((step) => (
          <div key={step.title} className="relative">
            <span className="absolute -left-[33px] top-5 flex h-4 w-4 items-center justify-center rounded-full border border-gold bg-ink sm:-left-[49px]">
              <CircleDot className="h-2 w-2 text-gold" aria-hidden="true" />
            </span>
            <Card className="p-6 sm:p-8">
              <step.icon className="h-6 w-6 text-gold" aria-hidden="true" />
              <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">{step.title}</h2>
              <p className="muted-copy mt-3 max-w-3xl">{step.detail}</p>
              <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                {step.points.map((point) => (
                  <li key={point} className="inline-flex items-center gap-2 text-xs text-muted">
                    <Check className="h-3.5 w-3.5 text-gold" aria-hidden="true" /> {point}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ))}
      </div>

      <section className="mt-16 rounded-2xl border border-gold/25 bg-gold/[0.04] p-6 sm:p-9">
        <p className="eyebrow">What progress really means</p>
        <h2 className="section-title mt-4">Jobs report real server state.</h2>
        <p className="muted-copy mt-3 max-w-3xl">
          A job records its stage, status, numeric progress, message, attempt count and timestamps. The UI refreshes
          from <code className="rounded bg-black/40 px-1.5 py-0.5 text-gold">GET /api/jobs/:id</code> and stops polling
          when the job completes or fails — it never animates a bar to 100% on a timer.
        </p>
      </section>
    </div>
  )
}
