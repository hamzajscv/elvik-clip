import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, FileVideo, Loader2, Radio, Settings2 } from 'lucide-react'
import { SourceFields, defaultDraft, validateDraft, type DraftErrors } from '../components/SourceFields'
import { ProbeSummary } from '../components/ProbeSummary'
import { Badge, Button, Card, ErrorAlert, Input, ProgressBar, Select } from '../components/ui'
import { api } from '../lib/api'
import { CLIP_DURATION_PRESETS, LANGUAGES, formatBytes } from '../lib/config'
import type { AspectRatio, CropMode, Project, SourceDraft } from '../lib/types'

const stepLabels = ['Source', 'Settings', 'Submit']

function Stepper({ current }: { current: number }) {
  return (
    <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Creation steps">
      {stepLabels.map((label, index) => {
        const step = index + 1
        const state = step === current ? 'current' : step < current ? 'done' : 'upcoming'
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-current={state === 'current' ? 'step' : undefined}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-display text-xs font-semibold ${
                state === 'current' ? 'border-gold bg-gold text-black' : state === 'done' ? 'border-gold/60 text-gold' : 'border-line text-muted'
              }`}
            >
              {state === 'done' ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step}
            </span>
            <span className={`hidden text-xs font-medium sm:block ${state === 'current' ? 'text-white' : 'text-muted'}`}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function Generator() {
  const location = useLocation()
  const navigate = useNavigate()
  const initial = (location.state as { draft?: SourceDraft } | null)?.draft
  const [draft, setDraft] = useState<SourceDraft>(initial ?? defaultDraft())
  const [errors, setErrors] = useState<DraftErrors>({})
  const [step, setStep] = useState(1)
  const [project, setProject] = useState<Project | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)

  const patch = (update: Partial<SourceDraft>) => {
    setDraft((previous) => ({ ...previous, ...update }))
    setErrors((previous) => {
      const next = { ...previous }
      for (const key of Object.keys(update) as (keyof SourceDraft)[]) delete next[key]
      return next
    })
  }

  const createAndUpload = async () => {
    const validation = validateDraft(draft)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return
    setBusy(true)
    setError(null)
    try {
      const created = await api.projects.create({
        title: draft.title.trim() || (draft.file ? draft.file.name.replace(/\.[^.]+$/, '') : 'Untitled project'),
        source_type: draft.source_type,
        source_url: draft.source_type === 'url' ? draft.source_url.trim() : undefined,
        rights_confirmed: draft.rights_confirmed,
        language: draft.language,
        clip_duration: draft.clip_duration,
        clip_count: draft.clip_count,
        aspect_ratio: draft.aspect_ratio,
        crop_mode: draft.crop_mode,
      })
      let current = created
      if (draft.file) {
        setUploadProgress(1)
        current = await api.projects.upload(created.id, draft.file, setUploadProgress)
      }
      setProject(current)
      setStep(2)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the project.')
    } finally {
      setBusy(false)
      setUploadProgress(0)
    }
  }

  const saveSettings = async () => {
    if (!project) return
    const validation = validateDraft(draft)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return
    setBusy(true)
    setError(null)
    try {
      const updated = await api.projects.update(project.id, {
        title: draft.title.trim() || undefined,
        language: draft.language,
        clip_duration: draft.clip_duration,
        clip_count: draft.clip_count,
        aspect_ratio: draft.aspect_ratio,
        crop_mode: draft.crop_mode,
      })
      setProject(updated)
      setStep(3)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save settings.')
    } finally {
      setBusy(false)
    }
  }

  const startProcessing = async () => {
    if (!project) return
    setProcessing(true)
    setError(null)
    try {
      await api.projects.process(project.id)
      navigate(`/projects/${project.id}`, { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start processing.')
      setProcessing(false)
    }
  }

  return (
    <div className="atmosphere shell py-12 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Generator</p>
            <h1 className="section-title mt-3">Create a set of clips.</h1>
          </div>
          {project && <Badge tone="gold">Project #{String(project.id).slice(0, 8)}</Badge>}
        </div>

        <Stepper current={step} />

        {error && <div className="mb-5"><ErrorAlert message={error} onRetry={() => setError(null)} /></div>}

        <Card className="p-6 sm:p-8">
          {step === 1 && (
            <div className="animate-fade-in">
              <h2 className="font-display text-2xl font-semibold">Add your source</h2>
              <p className="muted-copy mt-2 text-sm">
                Uploads are sent to the API with real progress reporting, then probed on the server.
              </p>
              <div className="mt-7">
                <SourceFields draft={draft} onChange={patch} errors={errors} allowOriginalAspect disabled={busy} />
              </div>
              {busy && uploadProgress > 0 && (
                <div className="mt-6 rounded-xl border border-line bg-black/20 p-4">
                  <ProgressBar value={uploadProgress} label="Uploading source" />
                  <p className="mt-2 text-xs text-muted">
                    {draft.file ? `${formatBytes(draft.file.size)} · keep this tab open` : 'Working…'}
                  </p>
                </div>
              )}
              <div className="mt-8 flex justify-end border-t border-line pt-6">
                <Button size="lg" loading={busy} onClick={() => void createAndUpload()}>
                  {draft.file ? 'Upload & continue' : 'Create project'}{' '}
                  {!busy && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </Button>
              </div>
            </div>
          )}

          {step === 2 && project && (
            <div className="animate-fade-in">
              <h2 className="font-display text-2xl font-semibold">Tune the settings</h2>
              <p className="muted-copy mt-2 text-sm">These are saved to the project before processing starts.</p>

              <div className="mt-7"><ProbeSummary project={project} /></div>

              <div className="mt-7 grid gap-5 sm:grid-cols-2">
                <Select
                  label="Language"
                  options={LANGUAGES}
                  value={draft.language}
                  onChange={(event) => patch({ language: event.target.value })}
                />
                <Input
                  label="Project title"
                  value={draft.title}
                  maxLength={120}
                  onChange={(event) => patch({ title: event.target.value })}
                />
                <div>
                  <span className="label">Clip duration (seconds)</span>
                  <div className="flex flex-wrap gap-2">
                    {CLIP_DURATION_PRESETS.map((seconds) => (
                      <button
                        key={seconds}
                        type="button"
                        aria-pressed={draft.clip_duration === seconds}
                        onClick={() => patch({ clip_duration: seconds })}
                        className={`h-10 rounded-lg border px-3 text-xs font-semibold transition ${
                          draft.clip_duration === seconds ? 'border-gold bg-gold/10 text-gold' : 'border-line text-muted hover:text-white'
                        }`}
                      >
                        {seconds}s
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={90}
                    value={draft.clip_duration}
                    onChange={(event) => patch({ clip_duration: Number(event.target.value) })}
                    aria-label="Custom clip duration in seconds"
                    className="field mt-3 w-28"
                  />
                </div>
                <Input
                  label="Clip count"
                  type="number"
                  min={1}
                  max={10}
                  value={draft.clip_count}
                  onChange={(event) => patch({ clip_count: Number(event.target.value) })}
                  error={errors.clip_count}
                />
              </div>

              <div className="mt-7 grid gap-6 sm:grid-cols-2">
                <div>
                  <span className="label">Aspect ratio</span>
                  <div className="flex flex-wrap gap-2">
                    {(['original', '9:16', '1:1', '16:9'] as AspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        aria-pressed={draft.aspect_ratio === ratio}
                        onClick={() => patch({ aspect_ratio: ratio })}
                        className={`rounded-lg border px-3 py-2 text-xs transition ${
                          draft.aspect_ratio === ratio ? 'border-gold bg-gold/10 text-gold' : 'border-line text-muted hover:text-white'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>
                <Select
                  label="Crop mode"
                  options={[
                    { value: 'original', label: 'Original' },
                    { value: 'center', label: 'Center' },
                    { value: 'blurred', label: 'Blurred background' },
                  ]}
                  value={draft.crop_mode}
                  onChange={(event) => patch({ crop_mode: event.target.value as CropMode })}
                />
              </div>

              <div className="mt-8 flex justify-between border-t border-line pt-6">
                <Button variant="ghost" onClick={() => setStep(1)} disabled={busy}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
                </Button>
                <Button size="lg" loading={busy} onClick={() => void saveSettings()}>
                  Save settings <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {step === 3 && project && (
            <div className="animate-fade-in">
              <h2 className="font-display text-2xl font-semibold">Ready to process</h2>
              <p className="muted-copy mt-2 text-sm">
                Starting processing creates a server-side job. You will follow its real stage and progress on the
                project page.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                {[
                  { label: 'Project', value: project.title },
                  { label: 'Source', value: draft.source_type === 'url' ? draft.source_url : (draft.file?.name ?? project.source_filename ?? 'Uploaded file') },
                  { label: 'Language', value: draft.language },
                  { label: 'Clip length', value: `${draft.clip_duration}s` },
                  { label: 'Clips', value: String(draft.clip_count) },
                  { label: 'Format', value: `${draft.aspect_ratio} · ${draft.crop_mode}` },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-line bg-black/20 p-4">
                    <p className="label mb-1.5">{row.label}</p>
                    <p className="break-all text-sm text-white">{row.value || '—'}</p>
                  </div>
                ))}
              </div>

              <ProbeSummary project={project} />

              <div className="mt-8 flex justify-between border-t border-line pt-6">
                <Button variant="ghost" onClick={() => setStep(2)} disabled={processing}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Settings
                </Button>
                <Button size="lg" loading={processing} onClick={() => void startProcessing()}>
                  {processing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Radio className="h-4 w-4" aria-hidden="true" />}
                  Start processing
                </Button>
              </div>
            </div>
          )}
        </Card>

        <p className="mt-6 flex items-center gap-2 text-xs text-muted">
          <FileVideo className="h-4 w-4 text-gold" aria-hidden="true" />
          <span><Settings2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Every setting is persisted through the API before a job begins.</span>
        </p>
      </div>
    </div>
  )
}
