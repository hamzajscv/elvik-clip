import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Captions,
  CircleAlert,
  Clock3,
  ExternalLink,
  FileVideo,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { ClipEditor } from '../components/ClipEditor'
import { JobCard } from '../components/JobCard'
import { ProbeSummary } from '../components/ProbeSummary'
import { TranscriptViewer } from '../components/TranscriptViewer'
import { Badge, Button, Card, EmptyState, ErrorAlert, Select, Skeleton } from '../components/ui'
import { useJobPoll } from '../hooks/useJobPoll'
import { useMediaUrl } from '../hooks/useMediaUrl'
import { api } from '../lib/api'
import { jobIsTerminal, type Clip, type ID, type Job, type Project, type Transcript } from '../lib/types'

function SourcePreview({ project }: { project: Project }) {
  const uploaded = project.source_type === 'upload'
  const media = useMediaUrl(uploaded ? api.projects.sourcePath(project.id) : null)

  if (uploaded) {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-black">
        {media.loading && (
          <div className="flex h-56 items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading source stream…
          </div>
        )}
        {media.error && <div className="p-4"><ErrorAlert message={media.error} /></div>}
        {media.url && (
          <video src={media.url} controls playsInline preload="metadata" className="max-h-[360px] w-full" aria-label="Original uploaded source" />
        )}
      </div>
    )
  }

  if (project.source_url && /^https?:\/\//i.test(project.source_url)) {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-black">
        <video src={project.source_url} controls playsInline preload="metadata" className="max-h-[360px] w-full" aria-label="Original source URL" />
        <p className="flex items-center gap-1.5 border-t border-line px-3 py-2 text-[11px] text-muted">
          <ExternalLink className="h-3 w-3" aria-hidden="true" /> Streamed directly from the source URL you provided.
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-line text-center">
      <FileVideo className="h-7 w-7 text-gold/70" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium">No source preview available</p>
      <p className="mt-1 max-w-xs text-xs text-muted">The source URL is missing or the file has not finished uploading.</p>
    </div>
  )
}

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [project, setProject] = useState<Project | null>(null)
  const [clips, setClips] = useState<Clip[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [transcript, setTranscript] = useState<Transcript | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [partialError, setPartialError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [selectedClipId, setSelectedClipId] = useState<ID | null>(null)
  const [clipTime, setClipTime] = useState(0)
  const [seek, setSeek] = useState<{ time: number; token: number } | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    setPartialError(null)
    const [projectResult, clipsResult, jobsResult, transcriptResult] = await Promise.allSettled([
      api.projects.get(id),
      api.projects.clips(id),
      api.projects.jobs(id),
      api.projects.transcript(id),
    ])
    if (projectResult.status === 'rejected') {
      setError(projectResult.reason instanceof Error ? projectResult.reason.message : 'Could not load this project.')
      setLoading(false)
      return
    }
    setProject(projectResult.value)
    if (clipsResult.status === 'fulfilled') {
      setClips(clipsResult.value)
      setSelectedClipId((previous) => previous ?? clipsResult.value[0]?.id ?? null)
    } else setPartialError('Clips could not be loaded.')
    if (jobsResult.status === 'fulfilled') setJobs(jobsResult.value)
    else setPartialError('Jobs could not be loaded.')
    if (transcriptResult.status === 'fulfilled') setTranscript(transcriptResult.value)
    else setPartialError('Transcript is not available yet.')
    setLoading(false)
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  const initialJobId = (location.state as { jobId?: ID } | null)?.jobId
  const preferredJobId = initialJobId ?? jobs.find((job) => !jobIsTerminal(job))?.id ?? jobs[0]?.id
  const poll = useJobPoll(preferredJobId)

  const failedJobs = useMemo(() => jobs.filter((job) => ['failed', 'error'].includes(job.status.toLowerCase())), [jobs])
  const selectedClip = clips.find((clip) => clip.id === selectedClipId) ?? clips[0]
  const transcriptTime = (Number(selectedClip?.start ?? 0) || 0) + clipTime

  const handleRetry = async () => {
    if (!id) return
    setRetrying(true)
    setActionError(null)
    try {
      await api.projects.retry(id)
      await load()
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not retry processing.')
    } finally {
      setRetrying(false)
    }
  }

  const handleDelete = async () => {
    if (!id || !window.confirm('Delete this project, its jobs and all generated clips? This cannot be undone.')) return
    setDeleting(true)
    setActionError(null)
    try {
      await api.projects.remove(id)
      navigate('/dashboard', { replace: true })
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not delete this project.')
      setDeleting(false)
    }
  }

  const handleSeek = (time: number) => {
    setSeek({ time, token: Date.now() })
    setClipTime(0)
  }

  if (loading) {
    return (
      <div className="shell py-12" aria-busy="true" aria-label="Loading project">
        <Skeleton className="mb-6 h-9 w-64" />
        <Skeleton className="mb-4 h-72 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    )
  }

  if (error || !project) {
    return (
      <div className="atmosphere shell py-16">
        <ErrorAlert message={error ?? 'Project not found.'} onRetry={() => void load()} />
        <Link to="/dashboard" className="link-gold mt-6 inline-flex items-center gap-2 text-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard
        </Link>
      </div>
    )
  }

  return (
    <div className="atmosphere shell py-10 sm:py-14">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-gold">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Dashboard
          </Link>
          <p className="eyebrow">Project #{String(project.id).slice(0, 8)}</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{project.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {project.status && <Badge tone="gold">{project.status}</Badge>}
            <Badge>{project.source_type === 'url' ? 'URL source' : 'Uploaded source'}</Badge>
            {project.created_at && (
              <span className="text-[11px] text-muted">Created {new Date(project.created_at).toLocaleString()}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </Button>
          <Button variant="danger" size="sm" loading={deleting} onClick={() => void handleDelete()}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete project
          </Button>
        </div>
      </div>

      {partialError && <div className="mb-5"><ErrorAlert message={partialError} /></div>}
      {actionError && <div className="mb-5"><ErrorAlert message={actionError} onRetry={() => setActionError(null)} /></div>}

      <section className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-5">
          <h2 className="mb-4 font-display text-xl font-semibold">Source preview</h2>
          <SourcePreview project={project} />
        </Card>
        <div className="space-y-5">
          <Card className="p-5">
            <ProbeSummary project={project} />
          </Card>
          <Card className="p-5">
            <h2 className="label mb-4">Generation settings</h2>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
              {[
                ['Language', project.language ?? '—'],
                ['Clip length', project.clip_duration ? `${project.clip_duration}s` : '—'],
                ['Clip count', project.clip_count ?? '—'],
                ['Aspect ratio', project.aspect_ratio ?? '—'],
                ['Crop mode', project.crop_mode ?? '—'],
                ['Rights confirmed', project.rights_confirmed ? 'Yes' : 'No'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="label mb-1">{label}</dt>
                  <dd className="text-white">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <Clock3 className="h-5 w-5 text-gold" aria-hidden="true" /> Processing
          </h2>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh jobs
          </Button>
        </div>
        {poll.job ? (
          <JobCard job={poll.job} onChanged={() => void load()} />
        ) : (
          <EmptyState icon={<Clock3 className="h-7 w-7" />} title="No job selected" description="Submit this project from the generator to start processing." />
        )}
        {poll.error && <div className="mt-3"><ErrorAlert message={poll.error} onRetry={() => void load()} /></div>}

        {failedJobs.length > 0 && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/[0.05] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm text-red-200">
                <CircleAlert className="h-4 w-4" aria-hidden="true" />
                {failedJobs.length} failed job(s) on this project
              </p>
              <Button variant="secondary" size="sm" loading={retrying} onClick={() => void handleRetry()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry processing
              </Button>
            </div>
            <p className="mt-2 text-xs text-red-200/70">
              {failedJobs.map((job) => job.error).filter(Boolean).join(' · ') || 'No error message was reported by the server.'}
            </p>
          </div>
        )}

        {jobs.length > 1 && (
          <div className="mt-4 grid gap-3 xl:grid-cols-2">
            {jobs.map((job) => <JobCard key={job.id} job={job} onChanged={() => void load()} compact />)}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold">
          <Captions className="h-5 w-5 text-gold" aria-hidden="true" /> Transcript
        </h2>
        <Card className="p-5">
          {clips.length > 1 && (
            <div className="mb-5 max-w-xs">
              <Select
                label="Seek in clip"
                options={clips.map((clip) => ({ value: String(clip.id), label: clip.title || `Clip ${String(clip.id).slice(0, 8)}` }))}
                value={String(selectedClip?.id ?? '')}
                onChange={(event) => {
                  setSelectedClipId(event.target.value)
                  setClipTime(0)
                }}
              />
            </div>
          )}
          <TranscriptViewer transcript={transcript} currentTime={transcriptTime} selectedClipTitle={selectedClip?.title} onSeek={handleSeek} />
        </Card>
      </section>

      <section id="clips" className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Generated clips</h2>
          <span className="text-xs text-muted">{clips.length} clip(s) from the API</span>
        </div>
        {clips.length === 0 ? (
          <EmptyState
            icon={<FileVideo className="h-7 w-7" />}
            title="No clips yet"
            description="Generated clips appear here when the processing job finishes. Use Refresh to check for updates."
            action={<Button variant="secondary" size="sm" onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh</Button>}
          />
        ) : (
          <div className="space-y-5">
            {clips.map((clip) => (
              <ClipEditor
                key={clip.id}
                clip={clip}
                onUpdated={(updated) => setClips((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))}
                onTime={(time) => {
                  if (!selectedClip || String(clip.id) === String(selectedClip.id)) setClipTime(time)
                }}
                seek={clip.id === selectedClip?.id ? seek : null}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
