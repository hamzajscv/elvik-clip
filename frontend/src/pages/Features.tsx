import { Link } from 'react-router-dom'
import {
  Captions,
  Clock3,
  Crop,
  FileText,
  FolderOpen,
  Gauge,
  Languages,
  Link2,
  Scissors,
  ShieldCheck,
  Volume2,
} from 'lucide-react'
import { Badge, Card, PageHeader } from '../components/ui'

const groups = [
  {
    title: 'Source & understanding',
    items: [
      { icon: Link2, name: 'URL or upload', text: 'Paste an http(s) URL or upload a file with real progress reporting. Metadata comes from a server-side probe of the media.' },
      { icon: Languages, name: 'Language selection', text: 'Choose a content language or let the pipeline auto-detect. The transcript viewer shows the detected language.' },
      { icon: FileText, name: 'Timestamped transcript', text: 'Read segments with start and end times. When word timings are available, individual words are highlighted as playback advances.' },
    ],
  },
  {
    title: 'Clip creation',
    items: [
      { icon: Scissors, name: 'Length & count', text: 'Pick 15, 30, 45, 60 or 90 second clips, or a custom duration, and choose how many clips to generate.' },
      { icon: Crop, name: 'Framing controls', text: 'Set 9:16, 1:1 or 16:9 with original, center or blurred crop modes, then adjust per clip in the editor.' },
      { icon: Clock3, name: 'Real job progress', text: 'Processing is a server-side job with stages, progress, messages, retry attempts and terminal states.' },
    ],
  },
  {
    title: 'Finishing',
    items: [
      { icon: Captions, name: 'Subtitle studio', text: 'Edit text plus font, size, color, outline, background, position, bold, italic and RTL for Arabic.' },
      { icon: Volume2, name: 'Audio & fades', text: 'Set volume, mute, and fade-in/fade-out per clip. Save changes to the API and request a new render.' },
      { icon: FolderOpen, name: 'Project workspace', text: 'Keep source, jobs, transcript and clips in one project. Download MP4, SRT and VTT through authenticated downloads.' },
    ],
  },
]

export function Features() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="Features"
        title="An editing workspace, not a black box."
        description="ELVIK CLIP gives you the first pass automatically, then exposes every meaningful decision so you can finish the edit yourself."
      >
        <Link to="/generator" className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-black hover:bg-goldsoft">
          Try the generator
        </Link>
      </PageHeader>

      <div className="space-y-12">
        {groups.map((group) => (
          <section key={group.title}>
            <div className="mb-5 flex items-center gap-4">
              <h2 className="font-display text-2xl font-semibold tracking-tight">{group.title}</h2>
              <div className="h-px flex-1 bg-line" />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {group.items.map((item) => (
                <Card key={item.name} className="p-6">
                  <item.icon className="h-5 w-5 text-gold" aria-hidden="true" />
                  <h3 className="mt-5 font-display text-lg font-semibold">{item.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.text}</p>
                </Card>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Gauge, title: 'No credit card', text: 'Initial release is free with clear, published limits.' },
          { icon: ShieldCheck, title: 'Rights confirmation', text: 'Every project requires you to confirm permission to edit.' },
          { icon: FileText, title: 'Editable outputs', text: 'Clip settings and subtitles are stored with your project.' },
          { icon: Clock3, title: 'Pollable jobs', text: 'Stage and progress come from the server, not a timer animation.' },
        ].map((item) => (
          <Card key={item.title} className="flex gap-3 p-5">
            <item.icon className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{item.text}</p>
            </div>
          </Card>
        ))}
      </section>

      <div className="mt-14 flex flex-wrap items-center gap-3">
        <Badge tone="gold">Free during initial release</Badge>
        <span className="text-sm text-muted">See exactly what is included.</span>
        <Link to="/pricing" className="link-gold text-sm font-medium">Pricing & limits</Link>
      </div>
    </div>
  )
}
