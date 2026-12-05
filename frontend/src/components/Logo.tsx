import { Link } from 'react-router-dom'

interface LogoMarkProps {
  className?: string
  title?: string
}

/** Geometric "E" built from three film frames and a film-strip spine. */
export function LogoMark({ className = 'h-9 w-9', title = 'ELVIK CLIP' }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="elvik-gold" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F2DA83" />
          <stop offset="0.55" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#9E7C18" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="7" height="36" rx="2" fill="url(#elvik-gold)" />
      <rect x="15" y="7" width="27" height="10" rx="2" fill="url(#elvik-gold)" />
      <rect x="15" y="19" width="21" height="10" rx="2" fill="url(#elvik-gold)" />
      <rect x="15" y="31" width="27" height="10" rx="2" fill="url(#elvik-gold)" />
      <g fill="#0B0B0B">
        <rect x="19.5" y="9.5" width="3" height="3" rx="0.6" />
        <rect x="34.5" y="9.5" width="3" height="3" rx="0.6" />
        <rect x="19.5" y="21.5" width="3" height="3" rx="0.6" />
        <rect x="28.5" y="21.5" width="3" height="3" rx="0.6" />
        <rect x="19.5" y="33.5" width="3" height="3" rx="0.6" />
        <rect x="34.5" y="33.5" width="3" height="3" rx="0.6" />
      </g>
      <path d="M8.2 19.5h3.6M8.2 28.5h3.6" stroke="#0B0B0B" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5" aria-label="ELVIK CLIP home">
      <LogoMark className="h-9 w-9 transition-transform duration-300 group-hover:rotate-[-6deg]" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-bold tracking-[0.16em] text-white">ELVIK</span>
        {!compact && (
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.42em] text-gold">Clip</span>
        )}
      </span>
    </Link>
  )
}
