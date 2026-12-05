import { PageHeader } from '../components/ui'
import { GITHUB_ISSUES_URL } from '../lib/config'

const sections = [
  {
    title: 'Your content and rights',
    body: 'You may only process videos you own or are authorized to edit. Each project requires an explicit rights confirmation. You remain responsible for the source material and for any captions or titles you publish.',
  },
  {
    title: 'Automated output',
    body: 'Clip detection, transcripts and subtitles are generated automatically and can be wrong. Review timing, wording and framing before publishing. The subtitle and trim editors exist so the final decision stays with you.',
  },
  {
    title: 'Free initial release',
    body: 'All currently available features are free. There is no paid tier, subscription or payment collection. Published limits can change between deployments; the API enforces the limits that apply to your server.',
  },
  {
    title: 'Availability',
    body: 'The service is provided as-is during the initial release. Processing jobs can fail; the project page surfaces the error and offers a retry action. No specific uptime or turnaround time is promised.',
  },
  {
    title: 'Acceptable use',
    body: 'Do not use the service to process material you have no rights to, to overload the API, or to attempt to access other accounts. Report problems through the GitHub issues channel instead of probing the service.',
  },
]

export function Terms() {
  return (
    <div className="atmosphere shell py-16 sm:py-20">
      <PageHeader
        eyebrow="Legal"
        title="Terms"
        description="The ground rules for using ELVIK CLIP during its initial release."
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
        Questions about these terms:{' '}
        <a href={GITHUB_ISSUES_URL} target="_blank" rel="noreferrer noopener" className="link-gold">
          open an issue
        </a>
        . This summary is not legal advice.
      </p>
    </div>
  )
}
