import { Link } from 'react-router-dom'
import { Compass, Layers3, MoveRight } from 'lucide-react'
import { Card, PageHeader } from '../components/ui'

export function About() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="About"
        title="Built for the edit after the recording."
        description="ELVIK CLIP is a tool by ELVIK for turning one long source into several short, editable clips. The initial release focuses on transparency: probe data, transcripts, job state and per-clip controls stay visible."
      >
        <Link to="/how-it-works" className="link-gold inline-flex items-center gap-2 text-sm font-medium">
          See the workflow <MoveRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            icon: Compass,
            title: 'A clear pipeline',
            text: 'Source, settings, processing, transcript and clips are separate stages. You always know where a project is.',
          },
          {
            icon: Layers3,
            title: 'Control in layers',
            text: 'Automation proposes the first cut; you adjust trim points, subtitles, framing and audio on every clip.',
          },
          {
            icon: MoveRight,
            title: 'Made to iterate',
            text: 'Re-render a clip after edits, retry a failed job, and download subtitle sidecars alongside the video.',
          },
        ].map((item) => (
          <Card key={item.title} className="p-6">
            <item.icon className="h-5 w-5 text-gold" aria-hidden="true" />
            <h2 className="mt-5 font-display text-xl font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{item.text}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-12 flex flex-col gap-5 p-7 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold">Have a question or an idea?</h2>
          <p className="muted-copy mt-2 max-w-xl">
            No support email backend is configured in the initial release. The GitHub issues link is the direct channel
            for bugs and feature requests.
          </p>
        </div>
        <Link to="/contact" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-gold/50 px-5 text-sm font-medium text-gold hover:bg-gold/10">
          Contact details
        </Link>
      </Card>
    </div>
  )
}
