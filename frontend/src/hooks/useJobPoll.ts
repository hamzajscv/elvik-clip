import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { jobIsTerminal, type ID, type Job } from '../lib/types'

interface PollState {
  job: Job | null
  error: string | null
  loading: boolean
}

/** Polls a single job and stops as soon as it reaches a terminal state. */
export function useJobPoll(jobId: ID | null | undefined, intervalMs = 2000): PollState {
  const [state, setState] = useState<PollState>({ job: null, error: null, loading: Boolean(jobId) })
  const latestJob = useRef<Job | null>(null)

  useEffect(() => {
    latestJob.current = null
    if (jobId == null) {
      setState({ job: null, error: null, loading: false })
      return
    }
    let active = true
    let timer: number | undefined
    setState({ job: null, error: null, loading: true })

    const tick = async () => {
      try {
        const job = await api.jobs.get(jobId)
        if (!active) return
        latestJob.current = job
        setState({ job, error: null, loading: false })
        if (jobIsTerminal(job) && timer !== undefined) {
          window.clearInterval(timer)
          timer = undefined
        }
      } catch (cause) {
        if (!active) return
        const message = cause instanceof Error ? cause.message : 'Could not load job status.'
        setState((previous) => ({ ...previous, error: message, loading: false }))
      }
    }

    void tick()
    timer = window.setInterval(() => {
      if (!latestJob.current || !jobIsTerminal(latestJob.current)) void tick()
    }, intervalMs)

    return () => {
      active = false
      if (timer !== undefined) window.clearInterval(timer)
    }
  }, [jobId, intervalMs])

  return state
}
