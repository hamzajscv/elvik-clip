import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { LogoMark } from '../components/Logo'

export function NotFound() {
  return (
    <div className="atmosphere shell flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
      <LogoMark className="h-14 w-14" />
      <p className="eyebrow mt-8">Error 404</p>
      <h1 className="display-title mt-4">This frame is empty.</h1>
      <p className="muted-copy mt-4 max-w-md">
        The page you asked for does not exist. Head back to the start or open your dashboard.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-black hover:bg-goldsoft">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back home
        </Link>
        <Link to="/dashboard" className="inline-flex h-11 items-center rounded-xl border border-line px-5 text-sm hover:border-gold/50">
          Dashboard
        </Link>
      </div>
    </div>
  )
}
