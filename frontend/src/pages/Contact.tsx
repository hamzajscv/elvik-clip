import { useState, type FormEvent } from 'react'
import { ArrowUpRight, Github, Info } from 'lucide-react'
import { Button, Card, Input, PageHeader, Textarea } from '../components/ui'
import { GITHUB_ISSUES_URL } from '../lib/config'

interface ContactForm {
  name: string
  email: string
  subject: string
  message: string
}

export function Contact() {
  const [form, setForm] = useState<ContactForm>({ name: '', email: '', subject: '', message: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof ContactForm, string>>>({})
  const [notice, setNotice] = useState(false)

  const patch = (key: keyof ContactForm, value: string) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: Partial<Record<keyof ContactForm, string>> = {}
    if (!form.name.trim()) next.name = 'Add your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.subject.trim().length < 3) next.subject = 'Add a short subject.'
    if (form.message.trim().length < 10) next.message = 'Describe your request in at least 10 characters.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setNotice(true)
    const title = `[${form.subject.trim()}] ${form.name.trim()}`
    const body = [
      form.message.trim(),
      '',
      '---',
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      '',
      '(Sent from the ELVIK CLIP contact form; no email backend is configured.)',
    ].join('\n')
    const issueUrl = `${GITHUB_ISSUES_URL.replace(/\/$/, '')}/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
    window.open(issueUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="Contact"
        title="Tell us what is not working."
        description="Support in the initial release runs through public GitHub issues. There is no email backend configured, so nothing is sent from this form to an inbox."
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="p-6 sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label="Your name"
                value={form.name}
                onChange={(event) => patch('name', event.target.value)}
                error={errors.name}
                placeholder="Your name"
                autoComplete="name"
              />
              <Input
                label="Email"
                type="email"
                value={form.email}
                onChange={(event) => patch('email', event.target.value)}
                error={errors.email}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <Input
              label="Subject"
              value={form.subject}
              onChange={(event) => patch('subject', event.target.value)}
              error={errors.subject}
              placeholder="Bug report, feature request, question…"
            />
            <Textarea
              label="Message"
              rows={7}
              value={form.message}
              onChange={(event) => patch('message', event.target.value)}
              error={errors.message}
              placeholder="What happened, what did you expect, and which page or project was involved?"
            />
            <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
              <Button type="submit">Open a prefilled GitHub issue</Button>
              <span className="text-xs text-muted">Opens in a new tab. No email is sent.</span>
            </div>
          </form>

          {notice && (
            <div className="mt-5 rounded-xl border border-gold/30 bg-gold/[0.06] p-4 text-sm leading-relaxed text-white/90" role="status">
              <strong className="font-semibold text-gold">No backend email is configured in this initial release.</strong>{' '}
              Nothing was emailed. A GitHub issue draft was opened with your message; if your browser blocked it, use
              the direct link below. Please remove personal details before posting publicly.
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="border-gold/25 bg-gold/[0.03] p-6">
            <Info className="h-5 w-5 text-gold" aria-hidden="true" />
            <h2 className="mt-4 font-display text-xl font-semibold">Direct support channel</h2>
            <p className="muted-copy mt-2 text-sm">
              Bugs, feature requests and questions all go to the project's GitHub issues. Include the project ID and
              job ID when reporting a processing problem.
            </p>
            <a
              href={GITHUB_ISSUES_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-gold/50 px-4 py-2.5 text-sm font-medium text-gold transition hover:bg-gold/10"
            >
              <Github className="h-4 w-4" aria-hidden="true" /> GitHub issues <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Card>
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">Before you write</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
              <li>— Include the page route and browser you used.</li>
              <li>— For failed jobs, copy the error message from the project page.</li>
              <li>— Never post access tokens or private video URLs in a public issue.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
