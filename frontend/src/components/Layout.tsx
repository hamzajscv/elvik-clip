import { Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Nav } from './Nav'
import { Footer } from './Footer'
import { API_BASE_URL } from '../lib/api'

function ApiBanner() {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem('elvik_api_url') || '' } catch { return '' }
  })
  const isLocalApi = /localhost|127\.0\.0\.1/i.test(API_BASE_URL)
  const isPublicSite = typeof window !== 'undefined' && !/localhost|127\.0\.0\.1/i.test(window.location.hostname)
  if (!isLocalApi || !isPublicSite) return null

  const save = () => {
    try {
      const v = value.trim().replace(/\/+$/, '')
      if (v) localStorage.setItem('elvik_api_url', v)
      else localStorage.removeItem('elvik_api_url')
    } catch { /* ignore */ }
    window.location.reload()
  }

  return (
    <div className="border-b border-gold/20 bg-gold/10 px-4 py-2 text-sm text-gold-100">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <p>
          This public demo UI is loaded, but the processing API is set to <code className="text-gold">{API_BASE_URL}</code>.
          Run the ELVIK CLIP backend locally, then set its URL here.
        </p>
        <button onClick={() => setOpen(v => !v)} className="rounded border border-gold/40 px-3 py-1 text-xs font-semibold text-gold hover:bg-gold/10">
          {open ? 'Close' : 'Set API URL'}
        </button>
      </div>
      {open && (
        <div className="mx-auto mt-2 flex max-w-7xl flex-wrap gap-2">
          <input value={value} onChange={e => setValue(e.target.value)} placeholder="http://127.0.0.1:8000"
            className="min-w-[260px] flex-1 rounded border border-white/10 bg-black/40 px-3 py-2 text-white placeholder:text-white/30" />
          <button onClick={save} className="rounded bg-gold px-3 py-2 text-xs font-semibold text-black">Save & reload</button>
          <p className="w-full text-xs text-white/50">Backend CORS must allow https://hamzajscv.github.io (set ELVIK_ALLOWED_ORIGINS).</p>
        </div>
      )}
    </div>
  )
}

export function Layout() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
      >
        Skip to content
      </a>
      <Nav />
      <ApiBanner />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
