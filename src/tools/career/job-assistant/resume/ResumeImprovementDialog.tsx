import { diffWords } from 'diff'
import {
  AlertTriangleIcon,
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  Loader2Icon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Textarea } from '@/shared/components/ui/textarea'

import {
  type ResumeImprovementProposal,
  type ResumeVersionItem,
  useApplyResumeImprovements,
  useExportResumeVersion,
  useGenerateResumeImprovements,
} from '../api'
import type { DiscoveredJob } from '../discovery/api'
import { exportResumeAsAtsPdf } from './exportPdf'

function WordDiffPreview({ original, suggested }: { original: string; suggested: string }) {
  const parts = diffWords(original || '', suggested || '')
  return (
    <div className="rounded-md border border-border/60 bg-background/80 p-2 text-xs leading-relaxed">
      {parts.map((part, idx) => {
        if (part.added) {
          return (
            <ins
              key={idx}
              className="rounded bg-emerald-500/20 px-0.5 text-emerald-900 no-underline dark:text-emerald-200"
            >
              {part.value}
            </ins>
          )
        }
        if (part.removed) {
          return (
            <del
              key={idx}
              className="rounded bg-rose-500/15 px-0.5 text-rose-800 line-through dark:text-rose-300"
            >
              {part.value}
            </del>
          )
        }
        return <span key={idx}>{part.value}</span>
      })}
    </div>
  )
}

export function ResumeImprovementDialog({
  open,
  onOpenChange,
  job,
  resumeId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  job: DiscoveredJob | null
  resumeId?: string | null
}) {
  const generate = useGenerateResumeImprovements()
  const apply = useApplyResumeImprovements()
  const exportVersion = useExportResumeVersion()

  const [proposal, setProposal] = useState<ResumeImprovementProposal | null>(null)
  const [decisions, setDecisions] = useState<Record<string, 'accepted' | 'rejected'>>({})
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [createdVersion, setCreatedVersion] = useState<ResumeVersionItem | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleGenerate = async () => {
    if (!job) return
    setErrorMsg(null)
    setCreatedVersion(null)
    try {
      const res = await generate.mutateAsync({
        jobId: job.id,
        resumeId: resumeId ?? null,
        jobPayload: {
          job_title: job.job_title,
          company_name: job.company_name,
          location: job.location,
          work_mode: job.work_mode,
          job_description: job.job_description,
          required_skills: job.required_skills,
          preferred_skills: job.preferred_skills,
        },
        useAi: true,
      })
      setProposal(res)
      const initialDecisions: Record<string, 'accepted' | 'rejected'> = {}
      for (const s of res.suggestions ?? []) {
        initialDecisions[s.id] = s.is_gap_only ? 'rejected' : 'accepted'
      }
      setDecisions(initialDecisions)
      setEdits({})
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate resume improvements')
    }
  }

  const handleApply = async () => {
    if (!proposal) return
    setErrorMsg(null)
    const approvedIds = Object.entries(decisions)
      .filter(([, state]) => state === 'accepted')
      .map(([id]) => id)
    if (approvedIds.length === 0) {
      setErrorMsg('Approve at least one rewrite before creating a tailored version.')
      return
    }
    try {
      const decisionList = (proposal.suggestions ?? []).map((s) => ({
        id: s.id,
        decision: decisions[s.id] ?? ('rejected' as const),
        edited_text: edits[s.id] ?? null,
      }))
      const res = await apply.mutateAsync({
        improvementId: proposal.id,
        decisions: decisionList,
        activateNewVersion: true,
      })
      if (res.created_version) {
        setCreatedVersion(res.created_version)
      }
      setProposal((prev) =>
        prev
          ? {
              ...prev,
              status: res.status,
              applied_version_id: res.created_version?.id ?? prev.applied_version_id,
            }
          : prev,
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create tailored resume version')
    }
  }

  const acceptedCount = Object.values(decisions).filter((d) => d === 'accepted').length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <SparklesIcon className="size-4 text-primary" aria-hidden />
            AI Resume Tailoring Assistant
          </DialogTitle>
          <DialogDescription className="text-xs">
            {job
              ? `Tailor your resume truthfully for ${job.job_title}${job.company_name ? ` at ${job.company_name}` : ''}. Original resume versions are always preserved.`
              : 'Generate grounded resume improvements for this role.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheckIcon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <span>
            <strong>Zero-Fabrication Guardrail:</strong> Every suggestion cites existing resume
            evidence. Unverified skills are marked as <em>Gap Only</em> and never invented.
          </span>
        </div>

        {errorMsg ? (
          <p className="rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
            {errorMsg}
          </p>
        ) : null}

        {!proposal ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/70 py-10 text-center">
            <FileTextIcon className="size-8 text-muted-foreground/60" aria-hidden />
            <div className="max-w-md space-y-1">
              <p className="text-sm font-medium">Generate Grounded Tailoring Suggestions</p>
              <p className="text-xs text-muted-foreground">
                Compare your active resume against this role&apos;s requirements to get side-by-side
                summary, skill ordering, and bullet-point rewrites.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              disabled={generate.isPending || !job}
              onClick={() => void handleGenerate()}
            >
              {generate.isPending ? (
                <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <SparklesIcon className="size-3.5" aria-hidden />
              )}
              {generate.isPending ? 'Analyzing resume & role…' : 'Generate Suggestions'}
            </Button>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {proposal.summary ? (
              <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {proposal.summary}
              </p>
            ) : null}

            {createdVersion ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Tailored Version v{createdVersion.version_number} Created!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Your original resume version remains untouched in version history.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    disabled={exportVersion.isPending}
                    onClick={() =>
                      void exportVersion.mutateAsync({
                        resumeId: createdVersion.resume_id,
                        versionId: createdVersion.id,
                        format: 'docx',
                        filenameBase: `tailored-${job?.company_name || 'resume'}-v${createdVersion.version_number}`,
                      })
                    }
                  >
                    <DownloadIcon className="size-3" aria-hidden />
                    Export DOCX
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    onClick={() =>
                      exportResumeAsAtsPdf(
                        createdVersion.structured_profile,
                        createdVersion.raw_text,
                        `tailored-${job?.company_name || 'resume'}-v${createdVersion.version_number}`,
                      )
                    }
                  >
                    <DownloadIcon className="size-3" aria-hidden />
                    Export ATS PDF
                  </Button>
                </div>
              </div>
            ) : null}

            {(proposal.suggestions ?? []).map((item) => {
              const state = decisions[item.id] ?? 'rejected'
              const currentText = edits[item.id] ?? item.suggested_text
              return (
                <div
                  key={item.id}
                  className={`space-y-2 rounded-lg border p-3 transition-colors ${
                    state === 'accepted'
                      ? 'border-emerald-500/40 bg-emerald-500/[0.03]'
                      : 'border-border/60 bg-card/30 opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-xs uppercase">
                        {item.section}
                      </Badge>
                      {item.is_gap_only ? (
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-500/40 text-xs text-amber-700 dark:text-amber-300"
                        >
                          <AlertTriangleIcon className="size-2.5" aria-hidden />
                          Gap Only (No Evidence)
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={state === 'accepted' ? 'default' : 'outline'}
                        className="h-6 gap-1 px-2 text-xs"
                        disabled={item.is_gap_only}
                        onClick={() =>
                          setDecisions((prev) => ({ ...prev, [item.id]: 'accepted' }))
                        }
                      >
                        <CheckIcon className="size-3" aria-hidden />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={state === 'rejected' ? 'secondary' : 'outline'}
                        className="h-6 gap-1 px-2 text-xs"
                        onClick={() =>
                          setDecisions((prev) => ({ ...prev, [item.id]: 'rejected' }))
                        }
                      >
                        <XIcon className="size-3" aria-hidden />
                        Skip
                      </Button>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">{item.rationale}</p>
                  {item.evidence_from_resume ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Evidence: {item.evidence_from_resume}
                    </p>
                  ) : null}

                  <WordDiffPreview original={item.original_text} suggested={currentText} />

                  {!item.is_gap_only ? (
                    <div className="space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        Editable rewrite:
                      </span>
                      <Textarea
                        rows={2}
                        className="text-xs"
                        value={currentText}
                        onChange={(e) =>
                          setEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                      />
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
          {proposal ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={generate.isPending}
                onClick={() => void handleGenerate()}
              >
                Regenerate
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  disabled={apply.isPending || acceptedCount === 0}
                  onClick={() => void handleApply()}
                >
                  {apply.isPending ? (
                    <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <CheckIcon className="size-3.5" aria-hidden />
                  )}
                  Create Tailored Version ({acceptedCount})
                </Button>
              </div>
            </>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
