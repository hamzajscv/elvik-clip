import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CircleAlert,
  Clock3,
  Database,
  FileVideo,
  FolderOpen,
  LifeBuoy,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { JobCard } from '../components/JobCard'
import { Badge, Button, Card, EmptyState, ErrorAlert, ProgressBar, Skeleton } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { FREE_LIMITS, GITHUB_ISSUES_URL, formatBytes } from '../lib/config'
import { getProbe, jobIsTerminal, type Clip, type Job, type Project } from '../lib/types'

interface JobWithProject extends Job {
  projectTitle: string
}

function probeSize(project: Project): number {
  const size = getProbe(project)?.format?.size
  const value = size == null ? NaN : Number(size)
  return Number.isFinite(value) ? value : 0
}

function clipSize(clip: Clip): number {
  const value = Number(clip.file_size_bytes ?? clip.file_size ?? 0)
  return Number.isFinite(value) ? value : 0
}

export function Dashboard() {
  const { user, logout } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [jobs, setJobs] = useState<JobWithProject[]>([])
  const [clips, setClips] = useState<Clip[]>([])
  const [retrying, setRetrying] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await api.projects.list()
      setProjects(list)
      const results = await Promise.allSettled(
        list.map(async (project) => ({
          project,
          jobs: await api.projects.jobs(project.id),
          clips: await api.projects.clips(project.id),
        })),
      )
      const collected = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
      setJobs(
        collected.flatMap(({ project, jobs: projectJobs }) =>
          projectJobs.map((job) => ({ ...job, projectTitle: project.title })),
        ),
      )
      setClips(collected.flatMap(({ clips: projectClips }) => projectClips))
      if (results.some((result) => result.status === 'rejected')) {
        setError('Some project details could not be loaded. The data shown below comes from the projects that responded.')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const activeIds = jobs.filter((job) => !jobIsTerminal(job)).map((job) => job.id)
  const activeKey = activeIds.map(String).join(',')

  useEffect(() => {
    if (!activeKey) return
    let active = true
    const ids = activeKey.split(',')
    const poll = async () => {
      const updates = await Promise.allSettled(ids.map((id) => api.jobs.get(id)))
      if (!active) return
      const byId = new Map(
        updates.flatMap((result) => (result.status === 'fulfilled' ? [[String(result.value.id), result.value] as const] : [])),
      )
      if (byId.size === 0) return
      setJobs((previous) =>
        previous.map((job) => {
          const updated = byId.get(String(job.id))
          return updated ? { ...job, ...updated } : job
        }),
      )
    }
    const timer = window.setInterval(() => void poll(), 3000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [activeKey])

  const stats = useMemo(() => {
    const activeJobs = jobs.filter((job) => !jobIsTerminal(job)).length
    const failedJobs = jobs.filter((job) => ['failed', 'error'].includes(job.status.toLowerCase()))
    const storage = projects.reduce((total, project) => total + probeSize(project), 0) + clips.reduce((total, clip) => total + clipSize(clip), 0)
    return { activeJobs, failedJobs, storage }
  }, [jobs, projects, clips])

  const handleRetry = async (job: Job) => {
    setRetrying(String(job.id))
    setError(null)
    try {
      await api.projects.retry(job.project_id)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not retry this job.')
    } finally {
      setRetrying(null)
    }
  }

  return (
    <div className="atmosphere shell py-12 sm:py-16">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1 className="section-title mt-3">Good to see you{user?.name ? `, ${user.name}` : ''}.</h1>
          <p className="muted-copy mt-2 text-sm">Everything below is read from your account through the API.</p>
        </div>
        <Link to="/generator" className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-black transition hover:bg-goldsoft">
          <Plus className="h-4 w-4" aria-hidden="true" /> New project
        </Link>
      </header>

      {error && <div className="mb-6"><ErrorAlert message={error} onRetry={() => void load()} /></div>}

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-28 w-full" />)}
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: FolderOpen, label: 'Projects', value: String(projects.length), note: 'Total in your account' },
              { icon: Clock3, label: 'Active jobs', value: String(stats.activeJobs), note: 'Polling live from the server' },
              { icon: FileVideo, label: 'Generated clips', value: String(clips.length), note: 'Across all projects' },
              { icon: Database, label: 'Storage', value: stats.storage > 0 ? formatBytes(stats.storage) : '—', note: 'From API-reported sizes' },
            ].map((item) => (
              <Card key={item.label} className="p-5">
                <div className="flex items-center justify-between">
                  <span className="label mb-0">{item.label}</span>
                  <item.icon className="h-4 w-4 text-gold" aria-hidden="true" />
                </div>
                <p className="mt-4 font-display text-3xl font-semibold tracking-tight">{item.value}</p>
                <p className="mt-1 text-[11px] text-muted">{item.note}</p>
              </Card>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.45fr_0.55fr]">
            <div className="space-y-6">
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold">Recent projects</h2>
                  <Link to="/generator" className="text-xs text-gold hover:underline">Create new</Link>
                </div>
                {projects.length === 0 ? (
                  <EmptyState
                    icon={<FolderOpen className="h-7 w-7" />}
                    title="No projects yet"
                    description="Add a video URL or upload a file to create your first project."
                    action={<Link to="/generator" className="inline-flex h-10 items-center rounded-xl bg-gold px-4 text-sm font-semibold text-black">Open generator</Link>}
                  />
                ) : (
                  <Card className="divide-y divide-line overflow-hidden">
                    {projects.slice(0, 8).map((project) => (
                      <Link
                        key={project.id}
                        to={`/projects/${project.id}`}
                        className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{project.title}</p>
                          <p className="mt-1 text-[11px] text-muted">
                            {project.source_type === 'url' ? 'URL source' : 'Uploaded source'}
                            {project.created_at ? ` · ${new Date(project.created_at).toLocaleDateString()}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          {project.status && <Badge>{project.status}</Badge>}
                          <ArrowUpRight className="h-4 w-4 text-gold" aria-hidden="true" />
                        </div>
                      </Link>
                    ))}
                  </Card>
                )}
              </section>

              <section>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold">Processing jobs</h2>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-gold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
                  </button>
                </div>
                {jobs.length === 0 ? (
                  <EmptyState icon={<Clock3 className="h-7 w-7" />} title="No jobs yet" description="Jobs appear here after you submit a project for processing." />
                ) : (
                  <div className="grid gap-3 xl:grid-cols-2">
                    {jobs.slice(0, 12).map((job) => (
                      <div key={job.id} className="space-y-2">
                        <JobCard job={job} showProjectLink onChanged={() => void load()} compact />
                        {['failed', 'error'].includes(job.status.toLowerCase()) && (
                          <Button variant="secondary" size="sm" loading={retrying === String(job.id)} onClick={() => void handleRetry(job)}>
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry processing
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <aside className="space-y-6">
              <Card className="p-5">
                <h2 className="font-display text-lg font-semibold">Storage usage</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Estimated from file sizes reported by the API for your sources and clips.
                </p>
                <div className="mt-5">
                  <ProgressBar
                    value={stats.storage > 0 ? (stats.storage / FREE_LIMITS.maxUploadBytes) * 100 : 0}
                    label={`${stats.storage > 0 ? formatBytes(stats.storage) : 'No size data'} / ${formatBytes(FREE_LIMITS.maxUploadBytes)} reference`}
                    tone="gold"
                  />
                </div>
                <p className="mt-3 text-[11px] text-muted">
                  The reference is the per-upload limit, not a hard account quota.
                </p>
              </Card>

              <Card className="p-5">
                <h2 className="font-display text-lg font-semibold">Account</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="label mb-0">Signed in as</dt>
                    <dd className="mt-1 break-all text-white">{user?.email ?? '—'}</dd>
                  </div>
                  {user?.name && (
                    <div>
                      <dt className="label mb-0">Name</dt>
                      <dd className="mt-1 text-white">{user.name}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="label mb-0">Session</dt>
                    <dd className="mt-1 inline-flex items-center gap-2 text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Bearer token active
                    </dd>
                  </div>
                </dl>
                <Button variant="secondary" size="sm" className="mt-5 w-full" onClick={() => void logout()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
                </Button>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  There is no password-change endpoint in the initial release.
                </p>
              </Card>

              <Card className="p-5">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <LifeBuoy className="h-4 w-4 text-gold" aria-hidden="true" /> Help & support
                </h2>
                <ul className="mt-4 space-y-3 text-sm">
                  <li><Link to="/how-it-works" className="link-gold">How processing works</Link></li>
                  <li><Link to="/contact" className="link-gold">Contact & issue reporting</Link></li>
                  <li><Link to="/privacy" className="link-gold">Privacy</Link></li>
                  <li>
                    <a href={GITHUB_ISSUES_URL} target="_blank" rel="noreferrer noopener" className="link-gold inline-flex items-center gap-1">
                      GitHub issues <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </li>
                </ul>
              </Card>

              {stats.failedJobs.length > 0 && (
                <Card className="border-red-500/25 p-5">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-red-200">
                    <CircleAlert className="h-4 w-4" aria-hidden="true" /> {stats.failedJobs.length} failed job(s)
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Use Retry on a failed job above. The latest error is shown on each job card.
                  </p>
                </Card>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
