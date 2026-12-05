import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Captions,
  Clapperboard,
  Crop,
  FileText,
  Play,
  ScanText,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import { SourceFields, defaultDraft, validateDraft, type DraftErrors } from '../components/SourceFields'
import { Badge, Button, Card, ErrorAlert } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import type { SourceDraft } from '../lib/types'

const features = [
  {
    icon: ScanText,
    title: 'Transcript-aware selection',
    body: 'See the transcript with timestamps and word-level timing, then shape each clip around the moment that matters.',
  },
  {
    icon: Crop,
    title: 'Built for every format',
    body: 'Choose 9:16, 1:1 or 16:9 with center or blurred cropping, then fine-tune the framing on each clip.',
  },
  {
    icon: Captions,
    title: 'Subtitles you control',
    body: 'Edit subtitle text and style: font, size, color, outline, background, position, RTL and emphasis.',
  },
  {
    icon: Clapperboard,
    title: 'Every clip is editable',
    body: 'Trim start and end points, adjust volume, add fades, request a fresh render and download SRT or VTT.',
  },
]

const steps = [
  {
    number: '01',
    title: 'Add your source',
    body: 'Paste a video URL or upload a file. Confirm you have the rights and choose your language.',
  },
  {
    number: '02',
    title: 'Set the format',
    body: 'Pick clip length, how many clips you want, aspect ratio and crop behavior.',
  },
  {
    number: '03',
    title: 'Review & export',
    body: 'Follow processing progress, review the transcript, edit each clip and download the result.',
  },
]

const faqs = [
  {
    question: 'Is ELVIK CLIP free during the initial release?',
    answer:
      'Yes. The initial release is free: there are no paid tiers, no checkout and no payment flow. Free-tier limits on file size, clip count and clip length are listed on the pricing page.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Yes. An account keeps your projects, processing jobs and generated clips together. Registration is free and happens before your first project is submitted.',
  },
  {
    question: 'What kinds of videos can I use?',
    answer:
      'You can provide an http(s) video URL or upload a video/audio file. Only process content you own or have explicit permission to edit; you confirm this when you create a project.',
  },
  {
    question: 'Can I edit clips after processing?',
    answer:
      'Yes. Every generated clip has its own editor for trimming, titles, subtitles, styling, framing, audio and fade settings, plus a render action for updated exports.',
  },
  {
    question: 'Where do I get help or report a problem?',
    answer:
      'There is no email backend configured in the initial release. Use the GitHub issues link on the Contact page to report bugs or request features.',
  },
]

export function Landing() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const [draft, setDraft] = useState<SourceDraft>(defaultDraft)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const patch = (update: Partial<SourceDraft>) => {
    setDraft((previous) => ({ ...previous, ...update }))
    setErrors((previous) => {
      const next = { ...previous }
      for (const key of Object.keys(update) as (keyof SourceDraft)[]) delete next[key]
      delete next.form
      return next
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validateDraft(draft)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return
    setSubmitting(true)
    if (isAuthenticated) {
      navigate('/generator', { state: { draft } })
    } else {
      navigate('/register', { state: { returnTo: '/generator', draft } })
    }
  }

  return (
    <div className="atmosphere">
      <section className="shell grid items-start gap-12 pb-20 pt-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14 lg:pt-24">
        <div className="animate-fade-up">
          <Badge tone="gold" className="mb-6">
            <Sparkles className="h-3 w-3" aria-hidden="true" /> For creators who ship daily
          </Badge>
          <h1 className="display-title">
            Turn long videos into <span className="text-gold">short</span>, engaging clips automatically.
          </h1>
          <p className="muted-copy mt-6 max-w-xl text-base">
            ELVIK CLIP turns one long recording into a set of ready-to-edit vertical, square or landscape clips —
            with a transcript, precise trims and subtitle controls in the same workspace.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#create" className="inline-flex h-12 items-center gap-2 rounded-xl bg-gold px-6 text-sm font-semibold text-black transition hover:bg-goldsoft">
              Create your first clips <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link to="/how-it-works" className="inline-flex h-12 items-center gap-2 rounded-xl border border-line px-5 text-sm text-white transition hover:border-gold/50">
              <Play className="h-4 w-4" aria-hidden="true" /> See how it works
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
            <span className="inline-flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gold" />Free in the initial release</span>
            <span className="inline-flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gold" />No payment flow</span>
            <span className="inline-flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gold" />You keep editorial control</span>
          </div>
        </div>

        <Card id="create" className="animate-fade-up overflow-hidden p-5 sm:p-7 [animation-delay:120ms]">
          <div className="mb-6 flex items-start justify-between gap-3 border-b border-line pb-5">
            <div>
              <p className="eyebrow">New project</p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">Start with your video</h2>
            </div>
            <span className="font-display text-xs tracking-widest text-muted">01 / 03</span>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            {errors.form && <div className="mb-5"><ErrorAlert message={errors.form} /></div>}
            <SourceFields draft={draft} onChange={patch} errors={errors} compact />
            <div className="mt-7 flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-muted">
                {isAuthenticated ? 'You will review and submit in the generator.' : 'A free account is required to save your project.'}
              </p>
              <Button type="submit" size="lg" loading={submitting} className="shrink-0">
                Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </form>
        </Card>
      </section>

      <section className="border-y border-line/70 bg-[#0d0d0c]/60 py-20">
        <div className="shell">
          <p className="eyebrow">The toolkit</p>
          <h2 className="section-title mt-4 max-w-2xl">Everything you need between the long video and the final clip.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, index) => (
              <Card key={feature.title} className="group p-6 transition-colors hover:border-gold/40">
                <div className="flex items-center justify-between">
                  <feature.icon className="h-6 w-6 text-gold" aria-hidden="true" />
                  <span className="font-display text-xs text-[#5c5b55]">0{index + 1}</span>
                </div>
                <h3 className="mt-6 font-display text-lg font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{feature.body}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="shell py-20">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="section-title mt-4">Three steps from source to ready-to-publish clip.</h2>
            <p className="muted-copy mt-4">
              Processing runs as real server-side jobs. You can watch stage and progress update, then open the project
              to edit whatever the automation got wrong.
            </p>
            <Link to="/how-it-works" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-gold hover:gap-3 transition-all">
              Full walkthrough <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <ol className="relative space-y-4 border-l border-line pl-6">
            {steps.map((step) => (
              <li key={step.number} className="relative">
                <span className="absolute -left-[34px] top-1 flex h-4 w-4 items-center justify-center rounded-full border border-gold bg-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                </span>
                <Card className="p-5">
                  <div className="flex items-baseline gap-4">
                    <span className="font-display text-sm font-semibold text-gold">{step.number}</span>
                    <h3 className="font-display text-lg font-semibold">{step.title}</h3>
                  </div>
                  <p className="mt-2 pl-9 text-sm leading-relaxed text-muted">{step.body}</p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="shell pb-20">
        <Card className="overflow-hidden p-6 sm:p-10">
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <p className="eyebrow">Example workflow</p>
              <h2 className="section-title mt-4">One recording, five moments.</h2>
              <p className="muted-copy mt-4">
                Imagine a 42-minute interview. You upload it, choose 9:16, 30-second clips and a count of five, then
                confirm you have permission to edit it. The service probes the file, builds a transcript and creates a
                processing job. When the job finishes, you open the project, read the timestamped transcript, trim a
                clip by a few seconds, fix a subtitle, choose a blurred background for a wide shot and export.
              </p>
              <p className="mt-4 text-xs text-muted">Illustrative example — nothing here is a claimed customer result.</p>
            </div>
            <div className="space-y-2 rounded-xl border border-line bg-[#0e0e0d] p-5 font-mono text-xs text-muted">
              <p><span className="text-gold">$</span> source: interview.mp4 · 42:00</p>
              <p><span className="text-gold">→</span> format: 9:16 · 30s · 5 clips · center crop</p>
              <p><span className="text-gold">→</span> job: probe → transcribe → detect → render</p>
              <p><span className="text-gold">→</span> review: transcript + clip editor</p>
              <p><span className="text-gold">→</span> export: MP4 · SRT · VTT</p>
              <div className="gold-rule my-4" />
              <p className="flex items-center gap-2"><WandSparkles className="h-4 w-4 text-gold" aria-hidden="true" /> You make the final edit.</p>
            </div>
          </div>
        </Card>
      </section>

      <section className="shell pb-24">
        <div className="grid gap-8 lg:grid-cols-[0.6fr_1.4fr]">
          <div>
            <p className="eyebrow">FAQ</p>
            <h2 className="section-title mt-4">Good questions.</h2>
            <p className="muted-copy mt-4">Still stuck? Use the GitHub issues link on the contact page.</p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {faqs.map((faq) => (
              <details key={faq.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-display text-base font-medium marker:hidden">
                  {faq.question}
                  <span className="text-xl leading-none text-gold transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="shell pb-24">
        <Card className="relative overflow-hidden px-6 py-12 text-center sm:px-10">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gold-fade" />
          <FileText className="mx-auto h-7 w-7 text-gold" aria-hidden="true" />
          <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight">Your next clip starts with one long video.</h2>
          <p className="muted-copy mx-auto mt-3 max-w-xl">Create a free account, add your source and let the pipeline do the first pass.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="inline-flex h-12 items-center gap-2 rounded-xl bg-gold px-6 text-sm font-semibold text-black transition hover:bg-goldsoft">
              Start free <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/pricing" className="inline-flex h-12 items-center rounded-xl border border-line px-6 text-sm text-white transition hover:border-gold/50">
              See free-tier limits
            </Link>
          </div>
        </Card>
      </section>
    </div>
  )
}
