import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRightIcon,
  BugIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ImagePlusIcon,
  MailIcon,
  CpuIcon,
  PencilIcon,
  PlusCircleIcon,
  RouteIcon,
  ShieldCheckIcon,
  TerminalIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useRouter } from '@/app/router'
import { getPrimaryTools } from '@/core/registry/userCategories'
import {
  buildIssueUrl,
  buildMailtoUrl,
  buildReportBody,
  formatDiagnostics,
  type IssueReport,
} from '@/core/support/config'
import { describeBrowser, describeOs, formatFileSize } from '@/core/support/diagnostics'
import { getToolName } from '@/i18n/toolLabels'
import { BackButton } from '@/shared/components/BackButton'
import { Autocomplete } from '@/shared/components/Autocomplete'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'
import { Textarea } from '@/shared/components/ui/textarea'
import { useSettings } from '@/shared/hooks/useSettings'
import { cn } from '@/shared/utils/cn'

import './report-issue-page.css'

const GENERAL_TOOL = '__general__'
const DRAFT_KEY = 'tbx.issue-report.draft.v1'
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
const MAX_ATTACHMENTS = 6
const ISSUE_KINDS = ['bug', 'ui', 'performance', 'other'] as const
type IssueKind = (typeof ISSUE_KINDS)[number]

const FIELD =
  'h-[var(--density-control-h)] rounded-lg border-0 bg-muted/70 shadow-inner focus-visible:bg-background focus-visible:ring-2'
const KIND_DOT: Record<IssueKind, string> = {
  bug: 'bg-destructive',
  ui: 'bg-primary',
  performance: 'bg-amber-500',
  other: 'bg-muted-foreground',
}

interface Attachment {
  id: string
  name: string
  size: number
  type: string
  url: string
}

interface Draft {
  title: string
  toolId: string
  kind: IssueKind
  description: string
  steps: string[]
  includeDiagnostics: boolean
}

function getIssueOrigin(search: string): { route: string; returnTo: string } {
  const requested = new URLSearchParams(search).get('from')
  if (!requested || !requested.startsWith('/') || requested.startsWith('//')) {
    return { route: '/report-issue', returnTo: '/' }
  }
  const path = requested.split('?')[0]
  if (path === '/report-issue') return { route: '/report-issue', returnTo: '/' }
  return { route: requested, returnTo: requested }
}

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Draft>
    const kind = ISSUE_KINDS.includes(parsed.kind as IssueKind) ? (parsed.kind as IssueKind) : 'bug'
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      toolId: typeof parsed.toolId === 'string' ? parsed.toolId : GENERAL_TOOL,
      kind,
      description: typeof parsed.description === 'string' ? parsed.description : '',
      steps: Array.isArray(parsed.steps) ? parsed.steps.map((step) => String(step)) : [''],
      includeDiagnostics: parsed.includeDiagnostics !== false,
    }
  } catch {
    return null
  }
}

function numberedSteps(steps: readonly string[]): string {
  return steps
    .map((step) => step.trim())
    .filter(Boolean)
    .map((step, index) => `${index + 1}. ${step}`)
    .join('\n')
}

export default function ReportIssuePage() {
  const { t } = useTranslation()
  const { path, search } = useRouter()
  const settings = useSettings()
  const origin = getIssueOrigin(search)
  const draft = useRef(readDraft()).current
  const [title, setTitle] = useState(draft?.title ?? '')
  const [toolId, setToolId] = useState(() => {
    if (draft?.toolId) return draft.toolId
    const sourcePath = origin.route.split('?')[0]
    return getPrimaryTools().find((tool) => tool.route === sourcePath)?.id ?? GENERAL_TOOL
  })
  const [kind, setKind] = useState<IssueKind>(draft?.kind ?? 'bug')
  const [description, setDescription] = useState(draft?.description ?? '')
  const [steps, setSteps] = useState<string[]>(draft?.steps?.length ? draft.steps : [''])
  const [stepsOpen, setStepsOpen] = useState(() => (draft?.steps ?? []).some((step) => step.trim()))
  const [includeDiagnostics, setIncludeDiagnostics] = useState(draft?.includeDiagnostics ?? true)
  const [inspect, setInspect] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attachError, setAttachError] = useState('')
  const [review, setReview] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [copiedReport, setCopiedReport] = useState('')
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const attachmentsRef = useRef(attachments)
  attachmentsRef.current = attachments

  useEffect(() => {
    ;(review ? previewRef.current : titleRef.current)?.focus({ preventScroll: true })
  }, [review])

  useEffect(() => {
    const payload: Draft = { title, toolId, kind, description, steps, includeDiagnostics }
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(payload))
      setSavedAt(Date.now())
    }, 400)
    return () => window.clearTimeout(timer)
  }, [title, toolId, kind, description, steps, includeDiagnostics])

  useEffect(
    () => () => {
      attachmentsRef.current.forEach((file) => URL.revokeObjectURL(file.url))
    },
    [],
  )

  const tools = useMemo(
    () =>
      getPrimaryTools()
        .map((tool) => ({ id: tool.id, name: getToolName(tool, t) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [t],
  )
  const toolName = tools.find((tool) => tool.id === toolId)?.name ?? t('support.report.general')
  const kindLabel = t(`support.report.kind.${kind}`)
  const version = chrome.runtime?.getManifest?.().version ?? 'unknown'
  const userAgent = navigator.userAgent
  const snapshot = useMemo(
    () => ({
      version,
      browser: describeBrowser(userAgent),
      os: describeOs(userAgent),
      route: origin.route === '/report-issue' ? path : origin.route,
      theme: settings?.theme ?? 'system',
      tool: toolName,
    }),
    [origin.route, path, settings?.theme, toolName, userAgent, version],
  )
  const diagnostics = useMemo(
    () =>
      formatDiagnostics({
        version: snapshot.version,
        userAgent,
        route: snapshot.route,
        theme: snapshot.theme,
      }),
    [snapshot, userAgent],
  )

  const filledSteps = numberedSteps(steps)
  const report: IssueReport = {
    title,
    toolName,
    kind: kindLabel,
    description,
    steps: filledSteps,
    diagnostics: includeDiagnostics ? diagnostics : '',
    attachments: attachments.map((file) => ({ name: file.name, size: file.size })),
  }
  const reportText = `${title.trim()}\n\n${buildReportBody(report)}`
  const ready = title.trim().length > 0 && description.trim().length > 0
  const copied = copiedReport === reportText
  const dirty =
    title.trim().length > 0 ||
    description.trim().length > 0 ||
    filledSteps.length > 0 ||
    attachments.length > 0
  const savedLabel = savedAt
    ? t('support.report.savedAt', {
        time: new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })
    : ''

  const copyReport = async () => {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(reportText)
      setCopiedReport(reportText)
    } catch (error) {
      console.error('Unable to copy issue report', error)
      setCopyError(t('support.report.copyError'))
    }
  }

  const copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(diagnostics)
      setCopiedDiagnostics(true)
      window.setTimeout(() => setCopiedDiagnostics(false), 1800)
    } catch (error) {
      console.error('Unable to copy diagnostics', error)
    }
  }

  const reviewReport = (event: FormEvent) => {
    event.preventDefault()
    if (ready) setReview(true)
  }

  const discard = () => {
    attachments.forEach((file) => URL.revokeObjectURL(file.url))
    setTitle('')
    setDescription('')
    setSteps([''])
    setKind('bug')
    setAttachments([])
    setIncludeDiagnostics(true)
    setReview(false)
    setAttachError('')
    sessionStorage.removeItem(DRAFT_KEY)
    setSavedAt(null)
    titleRef.current?.focus({ preventScroll: true })
  }

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return
    setAttachError('')
    const next: Attachment[] = []
    for (const file of Array.from(list)) {
      if (attachments.length + next.length >= MAX_ATTACHMENTS) break
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setAttachError(t('support.report.attachmentTooLarge'))
        continue
      }
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        type: file.type,
        url: URL.createObjectURL(file),
      })
    }
    if (next.length) setAttachments((current) => [...current, ...next])
    if (fileRef.current) fileRef.current.value = ''
  }

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const target = current.find((file) => file.id === id)
      if (target) URL.revokeObjectURL(target.url)
      return current.filter((file) => file.id !== id)
    })
  }

  return (
    <div className="report-page @container bg-background">
      <div className="flex h-full min-h-0 w-full min-w-0 flex-col px-[var(--density-page-pad)] pb-[var(--density-page-pad)] pt-2">
        <header className="shrink-0">
          <div className="flex items-center gap-2.5">
            <BackButton to={origin.returnTo} className="shrink-0" />
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 shadow-sm">
              <BugIcon className="size-4 text-primary" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[15px] font-semibold tracking-tight">
                {t('support.report.title', { defaultValue: 'Report an issue' })}
              </h1>
              <p className="truncate text-xs text-muted-foreground">{t('support.report.intro')}</p>
            </div>
          </div>
          <nav
            aria-label={t('support.report.progress')}
            className="mt-2 flex min-w-0 items-center gap-1 rounded-lg bg-muted/70 p-1"
          >
            <StepTab
              n={1}
              label={t('support.report.details')}
              current={!review}
              done={review}
              onClick={() => setReview(false)}
            />
            <span className="h-px w-3 bg-border" aria-hidden />
            <StepTab
              n={2}
              label={t('support.report.review')}
              current={review}
              disabled={!ready}
              onClick={() => ready && setReview(true)}
            />
          </nav>
        </header>

        {!review ? (
          <form onSubmit={reviewReport} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <section className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-xs">
              <div className="scrollbar-styled min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 @[420px]:p-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="report-title" className="text-[12px] font-semibold">
                        {t('support.report.issueTitle', { defaultValue: 'Title' })}
                      </Label>
                      <span className="text-[11px] text-muted-foreground">
                        {t('support.report.required')}
                      </span>
                    </div>
                    <Input
                      id="report-title"
                      ref={titleRef}
                      required
                      value={title}
                      placeholder={t('support.report.titlePlaceholder')}
                      className={FIELD}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 @[380px]:grid-cols-2">
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor="report-tool" className="text-[12px] font-semibold">
                        {t('support.report.affectedTool')}
                      </Label>
                      <Autocomplete
                        id="report-tool"
                        value={toolId}
                        onValueChange={setToolId}
                        placeholder={t('support.report.toolPlaceholder')}
                        noResultsLabel={t('support.report.noToolMatches')}
                        className="[&_input]:h-[var(--density-control-h)] [&_input]:rounded-lg [&_input]:border-0 [&_input]:bg-muted/70 [&_input]:shadow-inner"
                        options={[
                          { value: GENERAL_TOOL, label: t('support.report.general') },
                          ...tools.map((tool) => ({ value: tool.id, label: tool.name })),
                        ]}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor="report-kind" className="text-[12px] font-semibold">
                        {t('support.report.kind')}
                      </Label>
                      <Select value={kind} onValueChange={(value) => setKind(value as IssueKind)}>
                        <SelectTrigger id="report-kind" className={cn(FIELD, 'px-3')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ISSUE_KINDS.map((value) => (
                            <SelectItem key={value} value={value}>
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className={cn('size-1.5 rounded-full', KIND_DOT[value])} />
                                {t(`support.report.kind.${value}`)}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="rounded-lg bg-muted/50 p-3">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 text-left"
                      aria-expanded={stepsOpen}
                      onClick={() => setStepsOpen((open) => !open)}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <RouteIcon className="size-4 text-primary" aria-hidden />
                        <span className="text-[12px] font-semibold">
                          {t('support.report.stepsHeading')}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          ({t('common.optional')})
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        {filledSteps ? (
                          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                            {t('support.report.stepCount', { count: steps.filter((step) => step.trim()).length })}
                          </span>
                        ) : null}
                        <ChevronDownIcon
                          className={cn('size-4 text-muted-foreground transition-transform', stepsOpen && 'rotate-180')}
                          aria-hidden
                        />
                      </span>
                    </button>
                    {stepsOpen && (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-[12px] text-muted-foreground">{t('support.report.stepsHint')}</p>
                        {steps.map((step, index) => (
                          <div
                            key={index}
                            className="flex items-center gap-1 rounded-lg bg-background p-1 shadow-xs"
                          >
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                              {index + 1}
                            </span>
                            <Input
                              value={step}
                              aria-label={t('support.report.stepN', { n: index + 1 })}
                              placeholder={t('support.report.stepsPlaceholder')}
                              className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
                              onChange={(event) =>
                                setSteps((current) =>
                                  current.map((entry, i) => (i === index ? event.target.value : entry)),
                                )
                              }
                            />
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              aria-label={t('support.report.deleteStep')}
                              onClick={() =>
                                setSteps((current) =>
                                  current.length === 1 ? [''] : current.filter((_, i) => i !== index),
                                )
                              }
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-9 w-full text-primary"
                          onClick={() => setSteps((current) => [...current, ''])}
                        >
                          <PlusCircleIcon />
                          {t('support.report.addStep', { n: steps.length + 1 })}
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="report-description" className="text-[12px] font-semibold">
                        {t('support.report.description', { defaultValue: 'What went wrong?' })}
                      </Label>
                      <span className="text-[10px] text-muted-foreground">
                        {t('support.report.markdown')}
                      </span>
                    </div>
                    <Textarea
                      id="report-description"
                      required
                      rows={3}
                      value={description}
                      placeholder={t('support.report.descriptionPlaceholder')}
                      className="min-h-[4.5rem] rounded-lg border-0 bg-muted/70 shadow-inner"
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold">{t('support.report.evidence')}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {t('support.report.fileCount', { count: attachments.length })}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 @[340px]:grid-cols-2">
                      {attachments.map((file) => (
                        <div
                          key={file.id}
                          className="relative overflow-hidden rounded-lg bg-muted"
                        >
                          {file.type.startsWith('image/') ? (
                            <img src={file.url} alt="" className="aspect-video w-full object-cover" />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-primary">
                              <FileTextIcon className="size-6" aria-hidden />
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-foreground/70 px-2 py-1 text-[10px] text-background">
                            <span className="truncate">{file.name}</span>
                            <button
                              type="button"
                              className="flex size-5 items-center justify-center rounded-full bg-background/20 hover:bg-destructive"
                              aria-label={t('support.report.removeAttachment', { name: file.name })}
                              onClick={() => removeAttachment(file.id)}
                            >
                              <XIcon className="size-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {attachments.length < MAX_ATTACHMENTS && (
                        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg bg-muted/60 px-2 py-3 text-center hover:bg-muted @[340px]:aspect-video @[340px]:min-h-0 @[340px]:py-0">
                          <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ImagePlusIcon className="size-4" aria-hidden />
                          </span>
                          <span className="text-[11px] font-medium">{t('support.report.attach')}</span>
                          <span className="max-w-full truncate text-[10px] text-muted-foreground">
                            {t('support.report.attachHint')}
                          </span>
                          <input
                            ref={fileRef}
                            type="file"
                            accept="image/*,video/*,.log,.txt"
                            className="sr-only"
                            multiple
                            onChange={(event) => addFiles(event.target.files)}
                          />
                        </label>
                      )}
                    </div>
                    {attachError && (
                      <p role="alert" className="text-[11px] text-destructive">
                        {attachError}
                      </p>
                    )}
                  </div>

                  <div className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/60 p-2">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-background/70"
                      aria-label={t('support.report.inspectDiagnostics')}
                      onClick={() => setInspect(true)}
                    >
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                        <CpuIcon className="size-3.5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-semibold">
                          {t('support.report.diagnosticsTitle')}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-muted-foreground">
                          {snapshot.browser} • {snapshot.os}
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-2 pr-1">
                      <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-primary @[300px]:inline">
                        {includeDiagnostics
                          ? t('support.report.diagnosticsReady')
                          : t('support.report.diagnosticsExcluded')}
                      </span>
                      <Checkbox
                        id="report-diagnostics"
                        checked={includeDiagnostics}
                        onCheckedChange={(value) => setIncludeDiagnostics(value === true)}
                        aria-label={t('support.report.includeDiagnostics', {
                          defaultValue: 'Include basic diagnostics',
                        })}
                      />
                    </div>
                  </div>
              </div>
            </section>

            <footer className="mt-3 shrink-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-muted-foreground">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <ShieldCheckIcon className="size-3.5 shrink-0 text-primary" aria-hidden />
                  <span className="truncate">{t('support.report.noSecrets')}</span>
                </span>
                {savedLabel ? <span className="font-mono text-[10px]">{savedLabel}</span> : null}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="shrink-0"
                  disabled={!dirty}
                  aria-label={t('support.report.discard')}
                  title={t('support.report.discard')}
                  onClick={() => setDiscardOpen(true)}
                >
                  <Trash2Icon />
                </Button>
                <Button type="submit" disabled={!ready} className="h-[var(--density-control-h)] min-h-[var(--density-control-h)] flex-1">
                  {t('support.report.reviewAction')}
                  <ArrowRightIcon aria-hidden />
                </Button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            <div
              ref={previewRef}
              tabIndex={-1}
              role="region"
              aria-label={t('support.report.preview')}
              className="scrollbar-styled min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain outline-none"
            >
              <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 p-3 shadow-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <CheckIcon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold">{t('support.report.payloadReady')}</p>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {t('support.report.payloadHint')}
                    </p>
                  </div>
                </div>
              </div>

              <section className="space-y-3 rounded-xl bg-card p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                    {toolName}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      kind === 'bug'
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-primary/10 text-primary',
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full', KIND_DOT[kind])} />
                    {kindLabel}
                  </span>
                </div>
                <h2 className="text-[15px] font-semibold leading-snug tracking-tight">{title}</h2>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('support.report.problemSummary')}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {t('support.report.charCount', { count: description.trim().length })}
                    </span>
                  </div>
                  <p className="rounded-lg bg-muted/60 p-2.5 text-[12px] leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
                {attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('support.report.evidenceCount')}
                      </span>
                      <span className="font-mono text-[10px] text-primary">
                        {formatFileSize(attachments.reduce((sum, file) => sum + file.size, 0))}
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {attachments.map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center gap-2 rounded-lg bg-muted/60 px-2 py-1.5"
                        >
                          {file.type.startsWith('image/') ? (
                            <img src={file.url} alt="" className="size-10 rounded object-cover" />
                          ) : (
                            <span className="flex size-10 items-center justify-center rounded bg-muted text-primary">
                              <TerminalIcon className="size-4" aria-hidden />
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-semibold">{file.name}</span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {formatFileSize(file.size)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {includeDiagnostics && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('support.report.diagnosticsIncluded')}
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 @[400px]:grid-cols-3">
                      <DiagCell label={t('support.report.diag.browser')} value={snapshot.browser} />
                      <DiagCell label={t('support.report.diag.version')} value={snapshot.version} />
                      <DiagCell label={t('support.report.diag.os')} value={snapshot.os} />
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-muted-foreground"
                    onClick={() => setReview(false)}
                  >
                    <PencilIcon />
                    {t('support.report.edit')}
                  </Button>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                    <ShieldCheckIcon className="size-3" aria-hidden />
                    {t('support.report.sanitized')}
                  </span>
                </div>
              </section>
            </div>

            <div className="shrink-0 space-y-1.5">
              <Button asChild className="h-[var(--density-control-h)] w-full">
                <a href={buildIssueUrl(report)} target="_blank" rel="noopener noreferrer">
                  {t('support.report.openGithub', { defaultValue: 'Open GitHub issue' })}
                  <ExternalLinkIcon aria-hidden />
                </a>
              </Button>
              <div className="grid grid-cols-1 gap-1.5 @[360px]:grid-cols-2">
                <Button asChild variant="secondary" className="h-[var(--density-control-h)] min-w-0">
                  <a href={buildMailtoUrl(`One Panel — ${title.trim()}`, buildReportBody(report))}>
                    <MailIcon aria-hidden />
                    {t('support.report.email', { defaultValue: 'Email report' })}
                  </a>
                </Button>
                <Button type="button" variant="secondary" className="h-[var(--density-control-h)] min-w-0" onClick={() => void copyReport()}>
                  {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
                  {copied
                    ? t('support.report.copied', { defaultValue: 'Copied' })
                    : t('support.report.copy', { defaultValue: 'Copy report' })}
                </Button>
              </div>
              {copyError && (
                <p role="alert" className="text-[12px] text-destructive">
                  {copyError}
                </p>
              )}
              <p role="status" className="sr-only">
                {copied ? t('support.report.copied', { defaultValue: 'Copied' }) : ''}
              </p>
              <p className="text-pretty text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {t('support.report.noAutoSend')}
              </p>
            </div>
          </div>
        )}
      </div>

      <Sheet open={inspect} onOpenChange={setInspect}>
        <SheetContent side="bottom" showClose={false} className="gap-0 rounded-t-xl">
          <SheetHeader className="border-0 px-4 pb-2 pt-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <TerminalIcon className="size-4" aria-hidden />
                </span>
                <div>
                  <SheetTitle>{t('support.report.diagnosticsTitle')}</SheetTitle>
                  <SheetDescription>{t('support.report.diagnosticsSubtitle')}</SheetDescription>
                </div>
              </div>
              <Button
                type="button"
                size="icon-xs"
                variant="secondary"
                aria-label={t('dialogs.close')}
                onClick={() => setInspect(false)}
              >
                <XIcon />
              </Button>
            </div>
          </SheetHeader>
          <div className="space-y-1.5 px-4 pb-2">
            <DiagRow icon={BugIcon} label={t('support.report.diag.version')} value={`v${snapshot.version}`} />
            <DiagRow icon={TerminalIcon} label={t('support.report.diag.browser')} value={snapshot.browser} />
            <DiagRow icon={CpuIcon} label={t('support.report.diag.os')} value={snapshot.os} />
            <DiagRow icon={BugIcon} label={t('support.report.diag.tool')} value={snapshot.tool} />
            <DiagRow icon={RouteIcon} label={t('support.report.diag.route')} value={snapshot.route} />
          </div>
          <div className="mx-4 mb-3 flex items-start gap-2 rounded-lg bg-muted/70 p-2.5">
            <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <div>
              <p className="text-[12px] font-semibold">{t('support.report.privacyTitle')}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                {t('support.report.privacyGuarantee')}
              </p>
            </div>
          </div>
          <SheetFooter className="flex-col sm:flex-row">
            <Button type="button" variant="secondary" onClick={() => void copyDiagnostics()}>
              <CopyIcon />
              {copiedDiagnostics
                ? t('support.report.diagnosticsCopied')
                : t('support.report.copyDiagnostics')}
            </Button>
            <Button type="button" className="flex-1" onClick={() => setInspect(false)}>
              {t('support.report.closeDiagnostics')}
              <CheckIcon />
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title={t('support.report.discardTitle')}
        description={t('support.report.discardBody')}
        confirmLabel={t('support.report.discard')}
        destructive
        onConfirm={discard}
      />
    </div>
  )
}

function StepTab({
  n,
  label,
  current,
  done,
  disabled,
  onClick,
}: {
  n: number
  label: string
  current: boolean
  done?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-current={current ? 'step' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] transition-colors @[360px]:gap-1.5 @[360px]:px-2 @[360px]:text-[12px]',
        current
          ? 'bg-background font-semibold text-primary shadow-xs'
          : 'font-medium text-muted-foreground hover:text-foreground disabled:opacity-50',
      )}
    >
      <span
        className={cn(
          'flex size-4 items-center justify-center rounded-full font-mono text-[9px]',
          current || done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        {done ? <CheckIcon className="size-2.5" aria-hidden /> : n}
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </button>
  )
}

function DiagCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-muted/60 p-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate text-[11px] font-medium">{value}</p>
    </div>
  )
}

function DiagRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BugIcon
  label: string
  value: string
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-2.5 py-2">
      <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </span>
      <span className="max-w-[55%] truncate text-right text-[12px] font-medium">{value}</span>
    </div>
  )
}
