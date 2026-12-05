import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button, Card, ErrorAlert, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

function safeReturnTo(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard'
}

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)

  const state = location.state as { returnTo?: string; draft?: unknown } | null
  const returnTo = safeReturnTo(params.get('returnTo') ?? state?.returnTo ?? null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setLoading(true)
    try {
      await login(email.trim(), password.trim())
      navigate(returnTo, { replace: true, state: state?.draft ? { draft: state.draft } : undefined })
    } catch (cause) {
      setErrors({ form: cause instanceof ApiError ? cause.message : 'Could not log in. Try again.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="atmosphere shell flex min-h-[calc(100vh-72px)] items-center justify-center py-16">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <p className="eyebrow">Welcome back</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Log in to your workspace.</h1>
          <p className="muted-copy mt-2 text-sm">Your projects, jobs and clips are waiting.</p>
        </div>
        <Card className="p-6 sm:p-8">
          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
            {errors.form && <ErrorAlert message={errors.form} />}
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email}
              placeholder="you@example.com"
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              placeholder="Your password"
            />
            <Button type="submit" size="lg" loading={loading} className="w-full">
              Log in <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </Card>
        <p className="mt-6 text-center text-sm text-muted">
          No account yet?{' '}
          <Link
            to={`/register?returnTo=${encodeURIComponent(returnTo)}`}
            state={state?.draft ? { draft: state.draft } : undefined}
            className="link-gold font-medium"
          >
            Create one free
          </Link>
        </p>
      </div>
    </div>
  )
}
