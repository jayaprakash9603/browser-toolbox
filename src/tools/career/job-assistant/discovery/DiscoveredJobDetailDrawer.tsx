import {
  AlertCircleIcon,
  BookmarkCheckIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  EyeOffIcon,
  Loader2Icon,
  MapPinIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'

import { ResumeComparisonView } from '../resume/ResumeComparisonView'
import {
  type DiscoveredJobResult,
  useDismissDiscoveredJob,
  useMarkDiscoveredJobApplied,
  useSaveDiscoveredJob,
  useTrackDiscoveredJob,
  useVerifyDiscoveredJob,
} from './api'
import { applicationBadgeMeta } from './badges'

export function DiscoveredJobDetailDrawer({
  item,
  open,
  onOpenChange,
  onSelectApplication,
  onOpenTailor,
}: {
  item: DiscoveredJobResult | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectApplication?: (applicationId: string) => void
  onOpenTailor: (item: DiscoveredJobResult) => void
}) {
  const saveJob = useSaveDiscoveredJob()
  const dismissJob = useDismissDiscoveredJob()
  const trackJob = useTrackDiscoveredJob()
  const markApplied = useMarkDiscoveredJobApplied()
  const verifyJob = useVerifyDiscoveredJob()

  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  if (!item) return null
  const job = item.job
  const appMeta = applicationBadgeMeta(item.application_status)

  const handleVerify = async () => {
    setVerifyFeedback(null)
    try {
      const res = await verifyJob.mutateAsync(job.id)
      setVerifyFeedback(`${res.availability_status}: ${res.detail}`)
    } catch (err) {
      setVerifyFeedback(err instanceof Error ? err.message : 'Verification failed')
    }
  }

  const handleTrack = async () => {
    try {
      const res = await trackJob.mutateAsync(job.id)
      setActionMsg('Added to Application Tracker')
      if (res.application_id && onSelectApplication) {
        onSelectApplication(res.application_id)
      }
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to track job')
    }
  }

  const handleMarkApplied = async () => {
    try {
      await markApplied.mutateAsync(job.id)
      setActionMsg('Marked as Applied & synced with pipeline')
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to mark applied')
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[min(40rem,100%)] overflow-hidden p-0">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="text-xs">
              {job.source}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              {job.availability_status}
            </Badge>
            {item.filter_status === 'INSUFFICIENT_INFO' ? (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-xs text-amber-700 dark:text-amber-300"
              >
                Insufficient Info (Not Rejected)
              </Badge>
            ) : null}
          </div>
          <SheetTitle className="mt-1 text-base leading-snug">{job.job_title}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-foreground">
              {job.company_name || 'Unknown Company'}
            </span>
            {job.location ? (
              <span className="inline-flex items-center gap-0.5">
                <MapPinIcon className="size-3" aria-hidden />
                {job.location}
              </span>
            ) : null}
            {job.work_mode ? (
              <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                {job.work_mode}
              </Badge>
            ) : null}
            {job.salary_range ? <span>· {job.salary_range}</span> : null}
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Application History Status Banner */}
          {appMeta ? (
            <div
              className={`mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${appMeta.className}`}
            >
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {appMeta.label}
                  {item.matched_application_stage ? ` · Stage: ${item.matched_application_stage}` : ''}
                </p>
                {item.application_match_reason ? (
                  <p className="text-xs opacity-90">{item.application_match_reason}</p>
                ) : null}
              </div>
              {item.matched_application_id && onSelectApplication ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs"
                  onClick={() => {
                    onSelectApplication(item.matched_application_id!)
                    onOpenChange(false)
                  }}
                >
                  Open Tracked Application
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/60 px-4 py-2.5">
            {job.job_url ? (
              <Button type="button" size="sm" variant="default" className="h-8 gap-1 text-xs" asChild>
                <a href={job.job_url} target="_blank" rel="noreferrer">
                  <ExternalLinkIcon className="size-3" aria-hidden />
                  Open Job
                </a>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 gap-1 text-xs"
              onClick={() => onOpenTailor(item)}
            >
              <SparklesIcon className="size-3" aria-hidden />
              Tailor Resume
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 text-xs"
              disabled={trackJob.isPending}
              onClick={() => void handleTrack()}
            >
              <BriefcaseIcon className="size-3" aria-hidden />
              Track
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 text-xs"
              disabled={markApplied.isPending}
              onClick={() => void handleMarkApplied()}
            >
              <CheckCircle2Icon className="size-3" aria-hidden />
              Mark Applied
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 text-xs"
              disabled={verifyJob.isPending}
              onClick={() => void handleVerify()}
            >
              {verifyJob.isPending ? (
                <Loader2Icon className="size-3 animate-spin" aria-hidden />
              ) : (
                <ShieldCheckIcon className="size-3" aria-hidden />
              )}
              Verify URL
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={item.is_saved ? 'secondary' : 'ghost'}
              aria-label={item.is_saved ? 'Unsave job' : 'Save job'}
              onClick={() => void saveJob.mutate({ jobId: job.id, value: !item.is_saved })}
            >
              {item.is_saved ? (
                <BookmarkCheckIcon className="size-3.5 text-primary" />
              ) : (
                <BookmarkIcon className="size-3.5" />
              )}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Dismiss job"
              onClick={() => {
                void dismissJob.mutate({ jobId: job.id, value: !item.is_dismissed })
                onOpenChange(false)
              }}
            >
              <EyeOffIcon className="size-3.5 text-muted-foreground" />
            </Button>
          </div>

          {verifyFeedback || actionMsg ? (
            <div className="border-b border-border/50 bg-muted/30 px-4 py-1.5 text-xs text-muted-foreground">
              {verifyFeedback || actionMsg}
            </div>
          ) : null}

          <Tabs defaultValue="comparison" className="flex min-h-0 flex-1 flex-col">
            <TabsList className="mx-4 mt-2 w-fit shrink-0">
              <TabsTrigger value="comparison" className="text-xs">
                Match & ATS Analysis
              </TabsTrigger>
              <TabsTrigger value="description" className="text-xs">
                Job Description
              </TabsTrigger>
              <TabsTrigger value="provenance" className="text-xs">
                Provenance & Criteria
              </TabsTrigger>
            </TabsList>

            <TabsContent value="comparison" className="min-h-0 flex-1 overflow-y-auto p-4">
              <ResumeComparisonView
                matchSummary={item.match_summary}
                atsSummary={item.ats_summary}
                jobMatchScore={item.job_match_score}
                atsScore={item.ats_compatibility_score}
              />
            </TabsContent>

            <TabsContent value="description" className="min-h-0 flex-1 overflow-y-auto p-4">
              {job.required_skills.length > 0 ? (
                <div className="mb-3">
                  <p className="mb-1 text-xs font-semibold">Extracted Skills</p>
                  <div className="flex flex-wrap gap-1">
                    {job.required_skills.map((s) => (
                      <Badge key={s} variant="secondary" className="text-xs">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="whitespace-pre-wrap rounded-md border border-border/60 bg-card/40 p-3 text-xs leading-relaxed text-foreground/90">
                {job.job_description || 'No full job description was returned by this source.'}
              </div>
            </TabsContent>

            <TabsContent value="provenance" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              <div className="space-y-1 rounded-md border border-border/60 p-3">
                <p className="font-semibold">Listing Metadata & Provenance</p>
                <p className="text-xs text-muted-foreground">Source: {job.source} ({job.source_capability})</p>
                <p className="text-xs text-muted-foreground">Data origin: {job.data_origin}</p>
                <p className="text-xs text-muted-foreground">
                  First discovered: {new Date(job.first_seen_at).toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">
                  Last verified: {new Date(job.last_verified_at).toLocaleString()}
                </p>
                {job.experience_required ? (
                  <p className="text-xs text-muted-foreground">
                    Experience stated: {job.experience_required}
                  </p>
                ) : null}
              </div>

              {item.filter_reasons.length > 0 ? (
                <div className="space-y-1 rounded-md border border-border/60 p-3">
                  <p className="flex items-center gap-1 font-semibold">
                    <AlertCircleIcon className="size-3.5 text-amber-500" aria-hidden />
                    Criteria Notes ({item.filter_status})
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                    {item.filter_reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  )
}
