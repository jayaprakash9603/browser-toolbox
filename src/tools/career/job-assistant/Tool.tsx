import {
  BarChart2Icon,
  Columns3Icon,
  CompassIcon,
  DownloadIcon,
  InboxIcon,
  ListIcon,
  Loader2Icon,
  RadarIcon,
  RefreshCwIcon,
  SendIcon,
  SettingsIcon,
  SparklesIcon,
  UserIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { useRouter } from '@/app/router'
import { toolRegistry } from '@/core/registry'
import { ChatWorkspace } from '@/features/ai-chat/ChatWorkspace'
import { sendToActiveTab } from '@/tools/web/tabMessaging'
import { AuthGate } from '@/features/backend/AuthGate'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { ToolPage } from '@/shared/components/ToolPage'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { parseSearchParam, useDeepLinkTab } from '@/shared/hooks/useDeepLinkTab'

import { ApplicationDetailDrawer } from './ApplicationDetailDrawer'
import { ApplicationListView } from './ApplicationListView'
import {
  useApplications,
  useEmailReviewQueue,
  useEmailSyncStatus,
  useExportExcel,
  useLiveJobAssistantSync,
  useReviewQueue,
  useTriggerEmailSync,
} from './api'
import { DashboardPanel } from './dashboard/DashboardPanel'
import { useIngestBrowserJobs } from './discovery/api'
import { DiscoveryFeedPanel } from './discovery/DiscoveryFeedPanel'
import { KanbanBoard } from './KanbanBoard'
import { JaStatusPill } from './layout/JaStatusPill'
import { ProfilePanel } from './ProfilePanel'
import { QuickAddJobForm } from './QuickAddJobForm'
import { ResumePanel } from './ResumePanel'
import { ReviewQueuePanel } from './ReviewQueuePanel'
import { SettingsPanel } from './SettingsPanel'

const TOOL_ID = 'career.job-assistant'
const TABS = [
  'pipeline',
  'list',
  'review',
  'discovery',
  'dashboard',
  'assistant',
  'profile',
  'settings',
] as const
type TabId = (typeof TABS)[number]

export default function JobAssistantTool() {
  const tool = toolRegistry.getRegistered(TOOL_ID)
  const { path, search, navKey } = useRouter()
  const defaultTab: TabId = path.startsWith('/ai/assistant') ? 'assistant' : 'pipeline'
  const [tab, setTab] = useDeepLinkTab<TabId>('tab', TABS, defaultTab)

  const applications = useApplications()
  const browserReview = useReviewQueue()
  const emailReview = useEmailReviewQueue()
  const emailStatus = useEmailSyncStatus()
  const emailSync = useTriggerEmailSync()
  const exportExcel = useExportExcel()
  const ingestBrowser = useIngestBrowserJobs()
  const { liveTab, activityLabel, discoveryProgress } = useLiveJobAssistantSync()

  const [navSnapshot, setNavSnapshot] = useState({ search, navKey })
  const [selectedId, setSelectedId] = useState<string | null>(() => parseSearchParam(search, 'app'))
  const [actionToast, setActionToast] = useState<string | null>(null)

  // Deep-link support (?app=<applicationId>) from desktop notifications and in-page pill
  if (navSnapshot.search !== search || navSnapshot.navKey !== navKey) {
    setNavSnapshot({ search, navKey })
    const fromUrl = parseSearchParam(search, 'app')
    if (fromUrl) setSelectedId(fromUrl)
  }

  const rows = useMemo(() => applications.data?.data ?? [], [applications.data?.data])
  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const reviewCount = (browserReview.data?.length ?? 0) + (emailReview.data?.length ?? 0)
  const connectedGmail = emailStatus.data?.accounts?.find((acc) => acc.provider === 'gmail')?.address

  const showToast = (msg: string) => {
    setActionToast(msg)
    window.setTimeout(() => setActionToast(null), 3500)
  }

  const handleSyncEmail = async () => {
    try {
      const res = await emailSync.mutateAsync()
      const updated = Number((res as { applications_updated?: number })?.applications_updated ?? 0)
      showToast(updated > 0 ? `Email synced · ${updated} application(s) updated` : 'Email sync complete')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Email sync failed')
    }
  }

  const handleExportExcel = async () => {
    try {
      const res = await exportExcel.mutateAsync()
      showToast(`Exported ${res.filename}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Excel export failed')
    }
  }

  const handleSendToDiscovery = async () => {
    if (!liveTab || !liveTab.url) return
    try {
      let pageText: string | null = null
      try {
        const readable = await sendToActiveTab<{ text?: string }>({
          type: 'GET_READABLE_TEXT',
          scope: 'page',
        })
        if (readable?.text) pageText = readable.text.slice(0, 12000)
      } catch {
        // Fallback when content script cannot read active tab text
      }
      const hostname = (() => {
        try {
          return new URL(liveTab.url).hostname.toLowerCase()
        } catch {
          return 'browser'
        }
      })()
      const portalMap: Array<[string, string]> = [
        ['linkedin.com', 'linkedin'],
        ['naukri.com', 'naukri'],
        ['indeed.com', 'indeed'],
        ['glassdoor.com', 'glassdoor'],
        ['wellfound.com', 'wellfound'],
        ['internshala.com', 'internshala'],
        ['foundit.in', 'foundit'],
        ['cutshort.io', 'cutshort'],
        ['hirist.tech', 'hirist'],
        ['iimjobs.com', 'iimjobs'],
        ['myworkdayjobs.com', 'workday'],
      ]
      const matchedPortal = portalMap.find(([host]) => hostname.includes(host))?.[1] ?? 'browser_capture'
      const res = await ingestBrowser.mutateAsync({
        jobs: [
          {
            source: matchedPortal,
            job_title: liveTab.job?.jobTitle || 'Captured Job',
            company_name: liveTab.job?.companyName || hostname.replace(/^www\./, ''),
            job_url: liveTab.url,
            location: null,
            job_description: pageText,
          },
        ],
      })
      const first = res.items?.[0]
      const scoreHint =
        typeof first?.job_match_score === 'number' ? ` · ${Math.round(first.job_match_score)}% match` : ''
      showToast(`Sent to Discovery${scoreHint}`)
      setTab('discovery')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send page to Discovery')
    }
  }

  if (!tool) return null

  const liveJobLabel =
    liveTab && liveTab.classification !== 'NOT_JOB_RELATED'
      ? [liveTab.job?.companyName, liveTab.job?.jobTitle].filter(Boolean).join(' · ') ||
        liveTab.classification.replace(/_/g, ' ')
      : null

  return (
    <AuthGate>
      <ToolPage tool={tool} contentClassName="flex min-h-0 flex-col p-0">
        {/* Toolbar: live activity on the left, the two bulk actions on the right. */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-card/60 px-4 py-2.5"
          aria-label="Job Assistant status and actions"
          role="toolbar"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {activityLabel || emailSync.isPending || exportExcel.isPending ? (
              <JaStatusPill tone="info" live>
                {activityLabel ||
                  (emailSync.isPending ? 'Syncing mailbox…' : 'Generating Excel workbook…')}
              </JaStatusPill>
            ) : liveJobLabel ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (liveTab?.applicationId) setSelectedId(liveTab.applicationId)
                  }}
                  className="min-w-0 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Open ${liveJobLabel}`}
                >
                  <JaStatusPill tone="live" live className="max-w-[240px] hover:brightness-95">
                    {liveJobLabel}
                  </JaStatusPill>
                </button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 text-primary hover:bg-primary/10 hover:text-primary"
                  disabled={ingestBrowser.isPending}
                  onClick={() => void handleSendToDiscovery()}
                  title="Send this job page to Discovery for resume matching and application history check"
                >
                  {ingestBrowser.isPending ? (
                    <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <SendIcon className="size-3.5" aria-hidden />
                  )}
                  Send to Discovery
                </Button>
              </>
            ) : (
              <JaStatusPill tone="success" icon={RadarIcon}>
                Auto-tracking active
              </JaStatusPill>
            )}
            {connectedGmail ? (
              <JaStatusPill tone="success">Gmail connected · {connectedGmail}</JaStatusPill>
            ) : null}
            {actionToast ? (
              <span role="status" className="truncate text-xs font-medium text-foreground">
                {actionToast}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={emailSync.isPending}
              onClick={() => void handleSyncEmail()}
            >
              {emailSync.isPending ? (
                <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <RefreshCwIcon className="size-3.5" aria-hidden />
              )}
              Sync email
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={exportExcel.isPending}
              onClick={() => void handleExportExcel()}
            >
              {exportExcel.isPending ? (
                <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <DownloadIcon className="size-3.5" aria-hidden />
              )}
              Export Excel
            </Button>
          </div>
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as TabId)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList
            variant="attached"
            aria-label="Job Assistant sections"
            className="shrink-0 justify-start overflow-x-auto px-4 py-2"
          >
            <TabsTrigger value="pipeline" className="gap-1">
              <Columns3Icon className="size-3.5" aria-hidden />
              Pipeline
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-1">
              <ListIcon className="size-3.5" aria-hidden />
              List
            </TabsTrigger>
            <TabsTrigger value="review" className="gap-1">
              <InboxIcon className="size-3.5" aria-hidden />
              Review
              {reviewCount > 0 ? (
                <Badge
                  variant="secondary"
                  className="ml-0.5 h-5 min-w-5 bg-amber-500/20 px-1.5 text-xs text-amber-700 dark:text-amber-300"
                  aria-label={`${reviewCount} items need review`}
                >
                  {reviewCount}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="discovery" className="gap-1">
              <CompassIcon className="size-3.5" aria-hidden />
              Discovery
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="gap-1">
              <BarChart2Icon className="size-3.5" aria-hidden />
              Insights
            </TabsTrigger>
            <TabsTrigger value="assistant" className="gap-1">
              <SparklesIcon className="size-3.5" aria-hidden />
              Assistant
            </TabsTrigger>
            <TabsTrigger value="profile" className="gap-1">
              <UserIcon className="size-3.5" aria-hidden />
              Profile
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1">
              <SettingsIcon className="size-3.5" aria-hidden />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="pipeline"
            className="mt-0 min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col"
          >
            {applications.isLoading ? (
              <AppLoadingSkeleton variant="tool" label="Applications" />
            ) : (
              <div className="min-h-0 flex-1 overflow-hidden p-2">
                <KanbanBoard
                  applications={rows}
                  onSelect={(id) => {
                    setSelectedId(id)
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="list" className="mt-0 min-h-0 flex-1 overflow-auto">
            {applications.isLoading ? (
              <AppLoadingSkeleton variant="tool" label="Applications" />
            ) : (
              <ApplicationListView
                applications={rows}
                onSelect={(id) => {
                  setSelectedId(id)
                }}
              />
            )}
          </TabsContent>

          <TabsContent value="review" className="mt-0 min-h-0 flex-1 overflow-auto">
            <ReviewQueuePanel applications={rows} />
          </TabsContent>

          <TabsContent
            value="discovery"
            className="mt-0 min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col"
          >
            <DiscoveryFeedPanel
              liveProgress={discoveryProgress}
              onSelectApplication={(appId) => setSelectedId(appId)}
            />
          </TabsContent>

          <TabsContent value="dashboard" className="mt-0 min-h-0 flex-1 overflow-auto">
            <DashboardPanel onSelectApplication={(id) => setSelectedId(id)} />
          </TabsContent>

          <TabsContent
            value="assistant"
            className="mt-0 min-h-0 flex-1 overflow-hidden data-[state=active]:flex data-[state=active]:flex-col"
          >
            <ChatWorkspace />
          </TabsContent>

          <TabsContent value="profile" className="mt-0 min-h-0 flex-1 overflow-auto">
            <ProfilePanel />
            <ResumePanel />
          </TabsContent>

          <TabsContent value="settings" className="mt-0 min-h-0 flex-1 overflow-auto">
            <SettingsPanel />
          </TabsContent>
        </Tabs>

        {tab === 'pipeline' || tab === 'list' ? <QuickAddJobForm /> : null}

        <ApplicationDetailDrawer
          application={selected}
          open={selectedId !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
        />
      </ToolPage>
    </AuthGate>
  )
}
