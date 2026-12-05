import { Link } from 'react-router-dom'
import { ArrowRight, Check, Info } from 'lucide-react'
import { Badge, Card } from '../components/ui'
import { FREE_LIMITS, formatBytes } from '../lib/config'

const included = [
  'All core clip generation features',
  'URL and file uploads with media probing',
  'Timestamped transcript viewer',
  'Per-clip editing: trims, titles, subtitles, framing, audio and fades',
  'MP4, SRT and VTT downloads',
  'Server-side job progress and retries',
]

export function Pricing() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <div className="mx-auto max-w-3xl text-center">
        <Badge tone="gold" className="mb-6">Initial release</Badge>
        <h1 className="display-title">Free. No payment, no checkout, no paid tiers.</h1>
        <p className="muted-copy mx-auto mt-5 max-w-2xl">
          ELVIK CLIP is in its initial release. Everything currently available is offered for free. There is no
          payment flow, no subscription and no card collection anywhere in the app.
        </p>
      </div>

      <div className="mx-auto mt-12 max-w-3xl">
        <Card className="relative overflow-hidden border-gold/35 p-7 sm:p-10">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gold-fade" />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="eyebrow">The only plan</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Free tier</h2>
            </div>
            <div className="text-right">
              <div className="font-display text-5xl font-semibold tracking-tight text-gold">$0</div>
              <p className="mt-1 text-xs text-muted">forever for this release</p>
            </div>
          </div>

          <div className="gold-rule my-8" />

          <h3 className="label">Limits currently enforced</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              `Uploads up to ${formatBytes(FREE_LIMITS.maxUploadBytes)}`,
              `Up to ${FREE_LIMITS.maxClipsPerProject} clips per project`,
              `${FREE_LIMITS.minClipDurationSeconds}–${FREE_LIMITS.maxClipDurationSeconds} seconds per clip (custom value in that range)`,
              `Sources up to ${FREE_LIMITS.maxSourceMinutes} minutes`,
              `Accepted media: ${FREE_LIMITS.acceptedFormats.join(', ')}`,
              'Rights confirmation required for every project',
            ].map((limit) => (
              <li key={limit} className="flex items-start gap-2.5 text-sm text-white/85">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                {limit}
              </li>
            ))}
          </ul>

          <h3 className="label mt-9">What is included</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {included.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-white/85">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/register" className="inline-flex h-12 items-center gap-2 rounded-xl bg-gold px-6 text-sm font-semibold text-black hover:bg-goldsoft">
              Create a free account <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="text-xs text-muted">No card. No trial countdown.</span>
          </div>
        </Card>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-line bg-panel/60 p-5 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
          <p>
            These are the current defaults of the running service. If a limit changes with a deployment, the app reads
            its limits from <code className="rounded bg-black/40 px-1 text-gold">src/lib/config.ts</code>; the server
            remains the source of truth and will report validation errors directly in the form.
          </p>
        </div>
      </div>
    </div>
  )
}
