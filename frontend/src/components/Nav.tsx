import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { Logo } from './Logo'
import { buttonClasses } from './ui'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

export function Nav() {
  const { user, isAuthenticated, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search])

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-ink/85 backdrop-blur-xl">
      <nav className="shell flex h-[72px] items-center justify-between gap-6" aria-label="Main navigation">
        <Logo />

        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                  isActive ? 'text-gold' : 'text-muted hover:text-white'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          {isAuthenticated ? (
            <>
              <Link to="/dashboard" className={buttonClasses('ghost', 'sm')}>
                Dashboard
              </Link>
              <Link to="/generator" className={buttonClasses('primary', 'sm')}>
                New clip
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className={buttonClasses('ghost', 'sm', 'px-2')}
                aria-label={`Log out ${user?.name || user?.email || ''}`.trim()}
                title="Log out"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <Link
                to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`}
                className={buttonClasses('ghost', 'sm')}
              >
                Log in
              </Link>
              <Link
                to={`/register?returnTo=${encodeURIComponent(location.pathname)}`}
                className={buttonClasses('primary', 'sm')}
              >
                Get started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line text-white sm:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-ink px-5 py-4 sm:hidden">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm ${isActive ? 'bg-gold/10 text-gold' : 'text-muted'}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard" className={buttonClasses('secondary', 'md', 'w-full')}>
                  Dashboard
                </Link>
                <Link to="/generator" className={buttonClasses('primary', 'md', 'w-full')}>
                  New clip
                </Link>
                <button type="button" onClick={() => void handleLogout()} className={buttonClasses('ghost', 'md')}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className={buttonClasses('secondary', 'md', 'w-full')}>
                  Log in
                </Link>
                <Link to="/register" className={buttonClasses('primary', 'md', 'w-full')}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
