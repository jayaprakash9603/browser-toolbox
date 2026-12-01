import {
  BriefcaseIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  HashIcon,
  Loader2Icon,
  LockIcon,
  MailIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SaveIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Separator } from '@/shared/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'
import { Textarea } from '@/shared/components/ui/textarea'

import { gmailPermalink } from '@/core/jobDetection/gmailLinks'

import {
  type ApplicationRow,
  useApplicationDetail,
  useApplicationTimeline,
  useDeleteApplication,
  useEmailJobUpdates,
  useReanalyzeJob,
  useScrapeJob,
  useTransitionApplication,
  useUndoApplication,
  useUpdateApplication,
} from './api'
import {
  formatStatusLabel,
  KANBAN_COLUMN_META,
  KANBAN_COLUMNS,
  kanbanColumnForStatus,
} from './statusColumns'

function pct(value?: number | null): number | null {
  if (value == null || Number.isNaN(value)) return null
  return Math.round(value <= 1 ? value * 100 : value)
}

function PersonalNotesEditor({
  applicationId,
  initialNotes,
}: {
  applicationId: string
  initialNotes: string
}) {
  const update = useUpdateApplication()
  const [notes, setNotes] = useState(initialNotes)
  const [notesDirty, setNotesDirty] = useState(false)

  const saveNotes = async () => {
    await update.mutateAsync({ id: applicationId, patch: { notes } })
    setNotesDirty(false)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <FileTextIcon className="size-3.5" />
          Personal Notes
        </h3>
        {notesDirty ? (
          <Button
            type="button"
            size="sm"
            className="h-6 px-2 text-xs"
            disabled={update.isPending}
            onClick={() => void saveNotes()}
          >
            <SaveIcon className="mr-1 size-3" />
            Save notes
          </Button>
        ) : null}
      </div>
      <Textarea
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value)
          setNotesDirty(true)
        }}
        placeholder="Add interview prep notes, recruiter name, follow-up dates…"
        rows={3}
        className="text-xs"
      />
    </div>
  )
}

export function ApplicationDetailDrawer({
  application,
  open,
  onOpenChange,
}: {
  application: ApplicationRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const detailQuery = useApplicationDetail(open ? application?.id ?? null : null)
  const timelineQuery = useApplicationTimeline(open ? application?.id ?? null : null)
  const emailUpdates = useEmailJobUpdates(open ? application?.id ?? null : null)
  const [showEvidence, setShowEvidence] = useState(false)
  const transition = useTransitionApplication()
  const undo = useUndoApplication()
  const remove = useDeleteApplication()
  const reanalyze = useReanalyzeJob()
  const scrape = useScrapeJob()

  const detail = detailQuery.data
  const app = detail ?? application
  const job = detail?.job ?? null

  const [showFullDesc, setShowFullDesc] = useState(false)

  if (!app) return null

  const colMeta = KANBAN_COLUMN_META[kanbanColumnForStatus(app.status)]
  const company = app.company_name || job?.company_name || 'Unknown company'
  const title = app.title || job?.title || 'Untitled application'
  const jobUrl = app.job_url || job?.url
  const appUrl = app.application_url
  const requiredSkills = job?.required_skills ?? app.required_skills ?? []
  const preferredSkills = job?.preferred_skills ?? app.preferred_skills ?? []
  const technicalSkills = job?.technical_skills ?? []
  const softSkills = job?.soft_skills ?? []
  const responsibilities = job?.responsibilities ?? []
  const prepTopics = job?.interview_prep_topics ?? []
  const keywords = job?.job_keywords ?? []

  const handleDelete = async () => {
    await remove.mutateAsync(app.id)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:w-[440px] sm:max-w-[440px]">
        {/* Sticky Drawer Header */}
        <SheetHeader className="shrink-0 border-b px-4 py-3 text-left">
          <div className="flex items-start justify-between gap-2 pr-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{company}</p>
              <SheetTitle className="truncate text-base">{title}</SheetTitle>
              <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                {app.portal_name ? (
                  <span className="inline-flex items-center gap-1">
                    <GlobeIcon className="size-3" />
                    {app.portal_name}
                  </span>
                ) : null}
                {app.job_location || job?.location ? (
                  <span>· {app.job_location || job?.location}</span>
                ) : null}
                {app.work_mode || job?.work_mode ? (
                  <span className="capitalize">· {app.work_mode || job?.work_mode}</span>
                ) : null}
              </SheetDescription>
            </div>
          </div>

          {/* Quick controls bar */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select
              aria-label="Application status"
              value={kanbanColumnForStatus(app.status)}
              disabled={transition.isPending}
              onChange={(e) =>
                void transition.mutateAsync({ id: app.id, status: e.target.value })
              }
              className={`h-8 rounded-md border px-2 text-xs font-medium ${colMeta.badgeClass}`}
            >
              {KANBAN_COLUMNS.map((col) => (
                <option key={col} value={col} className="bg-background text-foreground">
                  {KANBAN_COLUMN_META[col].label}
                </option>
              ))}
            </select>
            {app.manual_status_override ? (
              <Badge variant="outline" className="gap-1 text-xs">
                <LockIcon className="size-2.5" />
                Manual lock
              </Badge>
            ) : null}
            {app.email_confirmation_status === 'confirmed' || app.submission_status === 'EMAIL_CONFIRMED' ? (
              <Badge variant="outline" className="gap-1 text-xs text-emerald-600">
                <MailIcon className="size-2.5" />
                Email verified
              </Badge>
            ) : app.email_confirmation_status === 'pending' ? (
              <Badge variant="outline" className="gap-1 text-xs">
                <MailIcon className="size-2.5" />
                Verification pending
              </Badge>
            ) : null}
            {app.gmail_permalink ? (
              <a
                href={app.gmail_permalink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <MailIcon className="size-3" />
                Open email
              </a>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs"
              disabled={undo.isPending}
              onClick={() => void undo.mutateAsync(app.id)}
            >
              <RotateCcwIcon className="mr-1 size-3" />
              Undo
            </Button>
            {jobUrl ? (
              <a
                href={jobUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLinkIcon className="size-3" />
                Job
              </a>
            ) : null}
            {appUrl && appUrl !== jobUrl ? (
              <a
                href={appUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLinkIcon className="size-3" />
                Portal
              </a>
            ) : null}
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-6 text-xs">
          {/* Email timeline first (Stitch drawer body). */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <MailIcon className="size-3.5" />
              Linked Email Updates ({emailUpdates.data?.length ?? 0})
            </h3>
            {emailUpdates.isLoading ? (
              <p className="text-muted-foreground">Loading linked emails…</p>
            ) : (emailUpdates.data?.length ?? 0) === 0 ? (
              <p className="rounded-lg border border-dashed p-2.5 text-muted-foreground">
                No matched emails yet. Sync your mailbox from the header or Settings to link confirmations, interviews, and decisions automatically.
              </p>
            ) : (
              <ul className="space-y-2">
                {(emailUpdates.data ?? []).map((msg) => (
                  <li key={msg.id} className="space-y-1 rounded-lg border bg-card p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary" className="text-xs capitalize">
                        {msg.email_type.replace(/_/g, ' ')}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {msg.received_at ? new Date(msg.received_at).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <p className="font-medium text-foreground">{msg.subject}</p>
                    {msg.sender_email ? (
                      <p className="text-xs text-muted-foreground">
                        From: {msg.sender_name ? `${msg.sender_name} <${msg.sender_email}>` : msg.sender_email}
                      </p>
                    ) : null}
                    <p className="line-clamp-2 text-xs text-muted-foreground">{msg.snippet}</p>
                    {gmailPermalink(msg.thread_id, msg.external_message_id) ? (
                      <a
                        href={gmailPermalink(msg.thread_id, msg.external_message_id) ?? '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <MailIcon className="size-3" />
                        Open email
                      </a>
                    ) : null}
                    {msg.extracted_payload?.meeting_link || msg.extracted_payload?.assessment_link ? (
                      <a
                        href={
                          msg.extracted_payload.meeting_link ||
                          msg.extracted_payload.assessment_link ||
                          '#'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <ExternalLinkIcon className="size-3" />
                        Open meeting / assessment link
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Separator />

          <section className="space-y-3">
            <PersonalNotesEditor
              key={app.id}
              applicationId={app.id}
              initialNotes={app.notes ?? ''}
            />

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <ClockIcon className="size-3.5" />
                Activity Timeline
              </h3>
              {(detail?.interviews?.length ?? 0) > 0 ? (
                <div className="space-y-1.5">
                  {detail?.interviews.map((iv) => (
                    <div
                      key={iv.id}
                      className="flex items-start gap-2 rounded-md border border-indigo-500/30 bg-indigo-500/5 p-2"
                    >
                      <CalendarIcon className="mt-0.5 size-3.5 shrink-0 text-indigo-500" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium capitalize text-foreground">{iv.kind}</p>
                        {iv.scheduled_at ? (
                          <p className="text-xs text-muted-foreground">
                            {new Date(iv.scheduled_at).toLocaleString()}
                          </p>
                        ) : null}
                        {iv.prep_notes ? (
                          <p className="text-xs text-muted-foreground">{iv.prep_notes}</p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {(timelineQuery.data?.items.length ?? detail?.events?.length ?? 0) === 0 ? (
                <p className="text-muted-foreground">No timeline events recorded yet.</p>
              ) : (
                <ol className="relative ml-2 space-y-2.5 border-l border-border pl-3.5">
                  {(timelineQuery.data?.items ??
                    (detail?.events ?? []).map((ev) => ({
                      source: 'application_event',
                      kind: ev.kind,
                      created_at: ev.created_at,
                      payload: ev.payload,
                      confidence: ev.confidence,
                      stage: null as string | null,
                    }))).map((ev, idx) => (
                    <li key={`${ev.source}-${ev.kind}-${idx}`} className="relative">
                      <span className="absolute top-1 -left-[19px] size-2 rounded-full bg-primary" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium capitalize text-foreground">
                          {ev.kind.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(ev.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {ev.source.replace(/_/g, ' ')}
                        {ev.stage ? ` · ${ev.stage.replace(/_/g, ' ')}` : ''}
                        {ev.payload && typeof ev.payload.to_status === 'string'
                          ? ` → ${formatStatusLabel(ev.payload.to_status)}`
                          : ''}
                        {ev.payload && typeof ev.payload.subject === 'string'
                          ? ` · ${ev.payload.subject}`
                          : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          <Separator />

          {/* Job Info */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <BriefcaseIcon className="size-3.5" />
                Job Details
              </h3>
              {jobUrl && job?.id ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  disabled={scrape.isPending}
                  onClick={() =>
                    void scrape.mutateAsync({ url: jobUrl, job_id: job.id, application_id: app.id })
                  }
                >
                  {scrape.isPending ? (
                    <Loader2Icon className="mr-1 size-3 animate-spin" />
                  ) : (
                    <RefreshCwIcon className="mr-1 size-3" />
                  )}
                  Scrape page
                </Button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-2.5">
              <MetaCell label="Company" value={company} />
              <MetaCell label="Location" value={app.job_location || job?.location || '—'} />
              <MetaCell label="Work mode" value={app.work_mode || job?.work_mode || '—'} />
              <MetaCell
                label="Employment"
                value={app.employment_type || job?.employment_type || '—'}
              />
              <MetaCell
                label="Salary"
                value={app.salary_range || job?.salary_range_text || '—'}
              />
              <MetaCell
                label="Experience / Seniority"
                value={
                  job?.seniority || app.seniority || job?.experience_required || app.experience_required || '—'
                }
              />
            </div>
            {job?.description_raw ? (
              <div className="rounded-lg border p-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-muted-foreground">Description</span>
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline"
                    onClick={() => setShowFullDesc((v) => !v)}
                  >
                    {showFullDesc ? 'Show less' : 'Show full'}
                  </button>
                </div>
                <p
                  className={`whitespace-pre-line text-xs text-foreground/90 ${showFullDesc ? '' : 'line-clamp-4'}`}
                >
                  {job.description_raw}
                </p>
              </div>
            ) : null}
          </section>

          <Separator />

          {/* SECTION 2: Application Metadata & 4-Axis Confidence */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ShieldCheckIcon className="size-3.5" />
              Application & Detection Confidence
            </h3>
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-2.5">
              <MetaCell
                label="Applied Date"
                value={app.applied_at ? new Date(app.applied_at).toLocaleString() : '—'}
              />
              <MetaCell
                label="Confirmation"
                value={
                  app.email_confirmation_status === 'confirmed'
                    ? 'Email confirmed'
                    : app.confirmation_received_at
                      ? `Browser (${new Date(app.confirmation_received_at).toLocaleDateString()})`
                      : 'Pending'
                }
              />
              <MetaCell
                label="Application / Ref ID"
                value={app.external_application_id || app.confirmation_reference || '—'}
                mono
              />
              <MetaCell label="Requisition ID" value={app.requisition_id || '—'} mono />
              <MetaCell
                label="Resume metadata"
                value={
                  app.resume_uploaded
                    ? app.resume_filename || 'Uploaded (filename hidden)'
                    : 'Not detected'
                }
              />
              <MetaCell label="Portal / Source" value={app.portal_name || app.applied_via || '—'} />
            </div>

            {app.detection_confidence != null || app.submission_confidence != null ? (
              <div className="space-y-1.5 rounded-lg border p-2.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Detection confidence
                </p>
                <ConfidenceBar label="Overall" value={pct(app.detection_confidence)} />
                <ConfidenceBar label="Submission evidence" value={pct(app.submission_confidence)} />
                <ConfidenceBar label="Portal & ATS match" value={pct(app.portal_confidence)} />
                <ConfidenceBar label="Job identity" value={pct(app.job_identity_confidence)} />
                <ConfidenceBar label="Application intent" value={pct(app.intent_confidence)} />
                {app.detection_evidence && Object.keys(app.detection_evidence).length > 0 ? (
                  <div className="pt-1">
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => setShowEvidence((value) => !value)}
                    >
                      {showEvidence ? 'Hide why detected' : 'Why detected?'}
                    </button>
                    {showEvidence ? (
                      <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted/40 p-2 text-[10px] leading-snug">
                        {JSON.stringify(app.detection_evidence, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <Separator />

          {/* SECTION 3: AI Job Analysis */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <SparklesIcon className="size-3.5" />
                AI Job Analysis
              </h3>
              <div className="flex items-center gap-1.5">
                {job?.ai_status ? (
                  <Badge variant="outline" className="text-xs capitalize">
                    {job.ai_status}
                  </Badge>
                ) : null}
                {job?.id ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-xs"
                    disabled={reanalyze.isPending}
                    onClick={() =>
                      void reanalyze.mutateAsync({ job_id: job.id, application_id: app.id })
                    }
                  >
                    {reanalyze.isPending ? (
                      <Loader2Icon className="mr-1 size-3 animate-spin" />
                    ) : (
                      <SparklesIcon className="mr-1 size-3" />
                    )}
                    Re-analyze
                  </Button>
                ) : null}
              </div>
            </div>

            {job?.job_summary || app.job_summary ? (
              <p className="rounded-lg border bg-primary/5 p-2.5 leading-relaxed text-foreground">
                {job?.job_summary || app.job_summary}
              </p>
            ) : (
              <p className="rounded-lg border border-dashed p-2.5 text-muted-foreground">
                {job?.id
                  ? 'AI analysis has not run yet or is queued for Ollama. Click “Re-analyze” to run now.'
                  : 'Link or scrape a job description to generate a structured AI summary and prep topics.'}
              </p>
            )}

            <SkillGroup title="Required Skills" items={requiredSkills} />
            <SkillGroup title="Preferred Skills" items={preferredSkills} />
            <SkillGroup title="Technical Skills" items={technicalSkills} />
            <SkillGroup title="Soft Skills" items={softSkills} />
            <SkillGroup title="ATS Keywords" items={keywords} />

            {responsibilities.length > 0 ? (
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Key Responsibilities</p>
                <ul className="list-disc space-y-0.5 pl-4 text-foreground/90">
                  {responsibilities.slice(0, 6).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {prepTopics.length > 0 ? (
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Interview Prep Topics</p>
                <ul className="list-disc space-y-0.5 pl-4 text-foreground/90">
                  {prepTopics.slice(0, 6).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-card px-4 py-3">
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <HashIcon className="size-3" />
            ID {app.id.slice(0, 8)}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={remove.isPending}
            onClick={() => void handleDelete()}
          >
            <Trash2Icon className="mr-1 size-3.5" />
            Delete application
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function MetaCell({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`truncate font-medium text-foreground ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </p>
    </div>
  )
}

function ConfidenceBar({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null
  const color =
    value >= 75 ? 'bg-emerald-500' : value >= 45 ? 'bg-amber-500' : 'bg-rose-500'
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums text-foreground">{value}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function SkillGroup({ title, items }: { title: string; items: string[] }) {
  if (!items || items.length === 0) return null
  return (
    <div className="space-y-1">
      <p className="font-medium text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-1">
        {items.slice(0, 14).map((item) => (
          <Badge key={item} variant="secondary" className="text-xs font-normal">
            <CheckCircle2Icon className="mr-1 size-2.5 text-emerald-500" />
            {item}
          </Badge>
        ))}
      </div>
    </div>
  )
}
