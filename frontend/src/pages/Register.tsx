import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Button, Card, Checkbox, ErrorAlert, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

function safeReturnTo(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard'
}

interface RegisterState {
  returnTo?: string
  draft?: unknown
}

export function Register() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { register } = useAuth()
  const state = location.state as RegisterState | null
  const returnTo = safeReturnTo(params.get('returnTo') ?? state?.returnTo ?? null)
  const draft = state?.draft

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [terms, setTerms] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; confirm?: string; terms?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Add your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.'
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    if (confirm !== password) next.confirm = 'Passwords do not match.'
    if (!terms) next.terms = 'Accept the terms to continue.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setLoading(true)
    try {
      await register(email.trim(), password, name.trim())
      navigate(returnTo, { replace: true, state: draft ? { draft } : undefined })
    } catch (cause) {
      setErrors({ form: cause instanceof ApiError ? cause.message : 'Could not create your account. Try again.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="atmosphere shell flex min-h-[calc(100vh-72px)] items-center justify-center py-16">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <p className="eyebrow">Get started</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Create your free account.</h1>
          <p className="muted-copy mt-2 text-sm">No card, no payment, no trial countdown.</p>
        </div>
        <Card className="p-6 sm:p-8">
          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
            {errors.form && <ErrorAlert message={errors.form} />}
            <Input label="Name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} error={errors.name} placeholder="Your name" />
            <Input label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} placeholder="you@example.com" />
            <Input label="Password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} hint="At least 8 characters." />
            <Input label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} error={errors.confirm} />
            <div>
              <Checkbox
                id="terms-accepted"
                checked={terms}
                onChange={(event) => {
                  setTerms(event.target.checked)
                  setErrors((previous) => ({ ...previous, terms: undefined }))
                }}
                label={<>I have read and accept the <Link to="/terms" className="link-gold">Terms</Link> and <Link to="/privacy" className="link-gold">Privacy</Link> summary.</>}
              />
              {errors.terms && <p className="mt-1.5 text-xs text-red-400" role="alert">{errors.terms}</p>}
            </div>
            <Button type="submit" size="lg" loading={loading} className="w-full">
              Create account <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <p className="flex items-center gap-2 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
              You will confirm rights for every video you process.
            </p>
          </form>
        </Card>
        <p className="mt-6 text-center text-sm text-muted">
          Already have an account? <Link to={`/login?returnTo=${encodeURIComponent(returnTo)}`} className="link-gold font-medium">Log in</Link>
        </p>
      </div>
    </div>
  )
}
