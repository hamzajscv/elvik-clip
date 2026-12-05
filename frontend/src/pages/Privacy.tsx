import { PageHeader } from '../components/ui'

const sections = [
  {
    title: 'What the app stores',
    body: 'An account stores your email address, name (if provided) and a bearer access token kept in your browser localStorage. Projects store the source URL or uploaded file, settings you chose, media probe metadata, transcripts and generated clips.',
  },
  {
    title: 'Why it is processed',
    body: 'Media is processed to probe its metadata, build a transcript with timings, detect candidate moments and render the clips you request. Clip edits and subtitle styles are saved so you can return to a project later.',
  },
  {
    title: 'Access and downloads',
    body: 'Authenticated API calls send your bearer token. Video playback and downloads are fetched as blobs in the browser because a plain media URL cannot carry the Authorization header. The token is removed from localStorage when you log out or when the API reports an expired session.',
  },
  {
    title: 'Your controls',
    body: 'You can delete a project from the project page or the dashboard. Because there is no account-deletion endpoint in the initial release, use the GitHub issues link on the Contact page to request account removal.',
  },
  {
    title: 'Third-party services',
    body: 'The interface loads fonts from Google Fonts. Support is handled through GitHub Issues if you choose to open one. No analytics or advertising trackers are included in this frontend.',
  },
]

export function Privacy() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="Legal"
        title="Privacy"
        description="A plain-language summary of how this initial release handles your account and media. The server you connect to is the authority for stored data."
      />
      <div className="max-w-3xl divide-y divide-line border-y border-line">
        {sections.map((section, index) => (
          <section key={section.title} className="py-7">
            <h2 className="font-display text-xl font-semibold">
              <span className="mr-3 text-sm text-gold">{String(index + 1).padStart(2, '0')}</span>
              {section.title}
            </h2>
            <p className="muted-copy mt-3">{section.body}</p>
          </section>
        ))}
      </div>
      <p className="mt-8 max-w-3xl text-xs leading-relaxed text-[#6e6e68]">
        This summary describes the initial release and is not legal advice.
      </p>
    </div>
  )
}
