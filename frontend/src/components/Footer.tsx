import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { LogoMark } from './Logo'
import { GITHUB_ISSUES_URL } from '../lib/config'

const groups = [
  {
    title: 'Product',
    links: [
      { to: '/features', label: 'Features' },
      { to: '/how-it-works', label: 'How it works' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/generator', label: 'Create clips' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/about', label: 'About ELVIK' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: '/privacy', label: 'Privacy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
]

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-[#0a0a09]">
      <div className="shell grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-8 w-8" />
            <span className="font-display text-base font-bold tracking-[0.16em]">ELVIK CLIP</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            Turn long videos into short, engaging clips automatically. Built for creators who publish every day.
          </p>
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-gold hover:underline"
          >
            Report an issue or request a feature <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {groups.map((group) => (
          <div key={group.title}>
            <h2 className="label">{group.title}</h2>
            <ul className="space-y-2.5">
              {group.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="text-sm text-muted transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="gold-rule" />
      <div className="shell flex flex-col gap-2 py-5 text-[11px] text-[#6e6e68] sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} ELVIK. All rights reserved.</span>
        <span>Initial release · Free to use · No payment required</span>
      </div>
    </footer>
  )
}
