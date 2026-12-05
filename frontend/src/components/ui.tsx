import {
  forwardRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-gold text-[#0B0B0B] font-semibold hover:bg-goldsoft active:bg-[#c09d2c] shadow-[0_10px_30px_-18px_rgba(212,175,55,.8)]',
  secondary:
    'border border-line bg-white/[0.03] text-white hover:border-gold/60 hover:bg-white/[0.06]',
  ghost: 'text-muted hover:text-white hover:bg-white/[0.05]',
  danger: 'border border-red-500/40 text-red-300 hover:bg-red-500/10 hover:border-red-400',
}

const sizeClasses: Record<Size, string> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[15px]',
}

export function buttonClasses(variant: Variant = 'primary', size: Size = 'md', className = ''): string {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

type CardProps = HTMLAttributes<HTMLDivElement> & { children: ReactNode }

export function Card({ children, className = '', ...props }: CardProps) {
  return (
    <div className={`surface ${className}`} {...props}>
      {children}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'gold' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const tones = {
    neutral: 'border-line text-muted',
    gold: 'border-gold/40 bg-gold/10 text-gold',
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    danger: 'border-red-500/30 bg-red-500/10 text-red-300',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

interface FieldShellProps {
  label?: string
  hint?: string
  error?: string
  htmlFor?: string
  children: ReactNode
  className?: string
}

export function FieldShell({ label, hint, error, htmlFor, children, className = '' }: FieldShellProps) {
  return (
    <div className={className}>
      {label && (
        <label className="label" htmlFor={htmlFor}>
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-red-400" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[#77776f]">{hint}</p>
      ) : null}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  hint?: string
  error?: string
  wrapperClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, wrapperClassName = '', className = '', id, ...props },
  ref,
) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\W+/g, '-') : undefined)
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={inputId} className={wrapperClassName}>
      <input
        ref={ref}
        id={inputId}
        {...props}
        aria-invalid={Boolean(error) || undefined}
        className={`field ${error ? 'field-error' : ''} ${className}`}
      />
    </FieldShell>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string
  hint?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className = '', id, ...props },
  ref,
) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\W+/g, '-') : undefined)
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={inputId}>
      <textarea
        ref={ref}
        id={inputId}
        {...props}
        aria-invalid={Boolean(error) || undefined}
        className={`field min-h-[120px] resize-y leading-relaxed ${error ? 'field-error' : ''} ${className}`}
      />
    </FieldShell>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string
  hint?: string
  error?: string
  options: { value: string; label: string }[]
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, options, className = '', id, ...props },
  ref,
) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\W+/g, '-') : undefined)
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={inputId}>
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          {...props}
          aria-invalid={Boolean(error) || undefined}
          className={`field appearance-none pr-9 ${error ? 'field-error' : ''} ${className}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-panel">
              {option.label}
            </option>
          ))}
        </select>
        <svg
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </FieldShell>
  )
})

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  description?: string
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className = '', id, ...props },
  ref,
) {
  const inputId = id ?? 'elvik-checkbox'
  return (
    <div className="flex items-start gap-3">
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        {...props}
        className={`mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line bg-[#0e0e0d] accent-gold ${className}`}
      />
      <div>
        <label htmlFor={inputId} className="cursor-pointer text-sm leading-snug text-white/90">
          {label}
        </label>
        {description && <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>}
      </div>
    </div>
  )
})

export function ProgressBar({
  value,
  label,
  tone = 'gold',
  className = '',
}: {
  value: number
  label?: string
  tone?: 'gold' | 'green' | 'red'
  className?: string
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  const fill = tone === 'green' ? 'bg-emerald-400' : tone === 'red' ? 'bg-red-400' : 'bg-gold'
  return (
    <div className={className}>
      {label && (
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="text-muted">{label}</span>
          <span className="font-display font-semibold tabular-nums text-white">{Math.round(clamped)}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${fill}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="mb-4 text-gold/70">{icon}</div>}
      <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 leading-relaxed">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-red-400/30 px-2.5 py-1 text-xs font-semibold text-red-100 hover:bg-red-500/10"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`skeleton-shine animate-shimmer rounded-lg ${className}`}
      aria-hidden="true"
    />
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-10 max-w-3xl">
      <p className="eyebrow">
        <span className="h-px w-6 bg-gold" aria-hidden="true" />
        {eyebrow}
      </p>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">{title}</h1>
      {description && <p className="muted-copy mt-4 max-w-2xl">{description}</p>}
      {children && <div className="mt-6">{children}</div>}
    </header>
  )
}
