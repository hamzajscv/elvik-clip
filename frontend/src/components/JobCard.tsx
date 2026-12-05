import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, ExternalLink } from 'lucide-react'
import { Badge, Button, Card, ErrorAlert, ProgressBar } from './ui'
import { api } from '../lib/api'
import { jobProgress, jobIsTerminal, type Job } from '../lib/types'

const ACTIVE_STATUSES = ['queued', 'pending', 'running', 'processing', 'in_progress', 'started']

function jobTone(job: Job): 'gold' | 'success' | 'danger' | 'warning' | 'neutral' {
  const status = job.status.toLowerCase()
  if (jobIsTerminal(job)) {
    if (['failed', 'error', 'canceled', 'cancelled'].includes(status)) return 'danger'
    return 'success'
  }
  if (ACTIVE_STATUSES.includes(status)) return 'gold'
  return 'neutral'
}

export function JobCard({
  job,
  onChanged,
  showProjectLink = false,
  compact = false,
}: {
  job: Job
  onChanged?: () => void
  showProjectLink?: boolean
  compact?: boolean
}) {
  const [localJob, setLocalJob] = useState<Job | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = localJob ?? job
  const canCancel = ACTIVE_STATUSES.includes(current.status.toLowerCase()) && !jobIsTerminal(current)

  const handleCancel = async () => {
    setCancelling(true)
    setError(null)
    try {
      const updated = await api.jobs.cancel(current.id)
      setLocalJob(updated)
      onChanged?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cancel this job.')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <Card className={compact ? 'p-4' : 'p-5'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#77776f]">#{String(current.id).slice(0, 8)}</span>
            <Badge tone={jobTone(current)}>{current.status}</Badge>
            {showProjectLink && (
              <Link
                to={`/projects/${current.project_id}`}
                className="inline-flex items-center gap-1 text-xs text-gold hover:underline"
              >
                Project <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
          <h3 className="mt-2 font-display text-base font-semibold">{current.stage || 'Queued'}</h3>
        </div>
        {canCancel && (
          <Button variant="danger" size="sm" loading={cancelling} onClick={() => void handleCancel()}>
            <Ban className="h-3.5 w-3.5" aria-hidden="true" /> Cancel
          </Button>
        )}
      </div>

      <ProgressBar
        className="mt-4"
        value={jobProgress(current)}
        label={`${current.stage || 'Job'} progress`}
        tone={current.status.toLowerCase().includes('fail') || current.status.toLowerCase().includes('cancel') ? 'red' : jobIsTerminal(current) ? 'green' : 'gold'}
      />

      {current.message && <p className="mt-3 text-xs leading-relaxed text-muted">{current.message}</p>}
      {current.error && <div className="mt-3"><ErrorAlert message={current.error} /></div>}
      {error && <div className="mt-3"><ErrorAlert message={error} /></div>}

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#6e6e68]">
        {typeof current.attempts === 'number' && <span>Attempt {current.attempts}</span>}
        {current.updated_at && <span>Updated {new Date(current.updated_at).toLocaleString()}</span>}
      </div>
    </Card>
  )
}
