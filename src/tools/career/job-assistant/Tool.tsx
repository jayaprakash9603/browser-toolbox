import {
  DownloadIcon,
  Loader2Icon,
  PlusIcon,
  RadarIcon,
  RefreshCwIcon,
  SendIcon,
  SettingsIcon,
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
import './layout/ja-stitch.css'
import { JA_SEGMENT_ICONS, JaSegmented } from './layout/JaSegmented'
import { JaStatusPill } from './layout/JaStatusPill'
import { JA_PAGE_INSET, JA_PAGE_INSET_X, JA_TAB_PANEL } from './layout/tokens'
import {
  isJaAppTab,
  isJaProfileTab,
  JA_TABS,
  primaryFromTab,
  type JaAppTab,
  type JaPrimaryTab,
  type JaProfileTab,
  type JaTabId,
} from './layout/navigation'
import { ProfilePanel } from './ProfilePanel'
import { QuickAddJobForm } from './QuickAddJobForm'
import { ResumePanel } from './ResumePanel'
import { ReviewQueuePanel } from './ReviewQueuePanel'
import { SettingsPanel } from './SettingsPanel'

const TOOL_ID = 'career.job-assistant'

export default function JobAssistantTool() {
  const tool = toolRegistry.getRegistered(TOOL_ID)
  const { path, search, navKey } = useRouter()
  const defaultTab: JaTabId = path.startsWith('/ai/assistant') ? 'assistant' : 'pipeline'
  const [tab, setTab] = useDeepLinkTab<JaTabId>('tab', JA_TABS, defaultTab)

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
  const [addOpen, setAddOpen] = useState(false)
  const [lastAppTab, setLastAppTab] = useState<JaAppTab>('pipeline')
  const [lastProfileTab, setLastProfileTab] = useState<JaProfileTab>('profile')

  if (navSnapshot.search !== search || navSnapshot.navKey !== navKey) {
    setNavSnapshot({ search, navKey })
    const fromUrl = parseSearchParam(search, 'app')
    if (fromUrl) setSelectedId(fromUrl)
  }

  if (isJaAppTab(tab) && tab !== lastAppTab) setLastAppTab(tab)
  if (isJaProfileTab(tab) && tab !== lastProfileTab) setLastProfileTab(tab)

  const rows = useMemo(() => applications.data?.data ?? [], [applications.data?.data])
  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const reviewCount = (browserReview.data?.length ?? 0) + (emailReview.data?.length ?? 0)
  const connectedGmail = emailStatus.data?.accounts?.find((acc) => acc.provider === 'gmail')?.address
  const primary = primaryFromTab(tab)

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

  const handlePrimaryChange = (value: string) => {
    const next = value as JaPrimaryTab
    if (next === 'applications') setTab(lastAppTab)
    else if (next === 'profile') setTab(lastProfileTab)
    else setTab(next)
  }

  if (!tool) return null

  const liveJobLabel =
    liveTab && liveTab.classification !== 'NOT_JOB_RELATED'
      ? [liveTab.job?.companyName, liveTab.job?.jobTitle].filter(Boolean).join(' · ') ||
        liveTab.classification.replace(/_/g, ' ')
      : null

  const statusBusy = Boolean(activityLabel || emailSync.isPending || exportExcel.isPending)
  const statusLabel = activityLabel
    ? activityLabel
    : emailSync.isPending
      ? 'Syncing mailbox…'
      : exportExcel.isPending
        ? 'Generating Excel workbook…'
        : liveJobLabel
          ? liveJobLabel
          : 'Auto-tracking active'

  const headerActions = (
    <>
      {statusBusy || liveJobLabel ? (
        <JaStatusPill
          tone={statusBusy ? 'info' : 'live'}
          live
          className="hidden max-w-[180px] md:inline-flex"
        >
          {statusLabel}
        </JaStatusPill>
      ) : (
        <span className="ja-auto-pill hidden md:inline-flex">
          <RadarIcon className="size-3.5 shrink-0" aria-hidden />
          Auto-tracking active
        </span>
      )}
      <span
        className="size-2 shrink-0 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none md:hidden"
        title={statusLabel}
        aria-label={statusLabel}
      />
      {liveJobLabel ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="hidden gap-1.5 text-primary hover:bg-primary/10 hover:text-primary lg:inline-flex"
          disabled={ingestBrowser.isPending}
          onClick={() => void handleSendToDiscovery()}
        >
          {ingestBrowser.isPending ? (
            <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <SendIcon className="size-3.5" aria-hidden />
          )}
          Send to Discovery
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="ja-btn-secondary hidden gap-2 rounded-md md:inline-flex"
        disabled={emailSync.isPending}
        onClick={() => void handleSyncEmail()}
      >
        {emailSync.isPending ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <RefreshCwIcon className="size-3.5" aria-hidden />
        )}
        <span className="hidden lg:inline">Sync email</span>
        <span className="lg:hidden">Sync</span>
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="ja-btn-secondary hidden gap-2 rounded-md md:inline-flex"
        disabled={exportExcel.isPending}
        onClick={() => void handleExportExcel()}
      >
        {exportExcel.isPending ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <DownloadIcon className="size-3.5" aria-hidden />
        )}
        <span className="hidden lg:inline">Export Excel</span>
        <span className="lg:hidden">Export</span>
      </Button>
      <Button
        type="button"
        size="sm"
        className="ja-btn-primary gap-2 rounded-md px-4"
        aria-label="Add Job"
        onClick={() => setAddOpen(true)}
      >
        <PlusIcon className="size-4" aria-hidden />
        <span className="md:hidden">Add</span>
        <span className="hidden md:inline">Add Job</span>
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="ja-btn-secondary hidden size-9 shrink-0 rounded-md sm:inline-flex"
        aria-label="Job Assistant settings"
        onClick={() => setTab('settings')}
      >
        <SettingsIcon className="size-4" aria-hidden />
      </Button>
    </>
  )

  return (
    <AuthGate>
      <div data-ja-stitch className="flex h-full min-h-0 flex-col">
      <ToolPage
        tool={tool}
        surfaceClassName="bg-[var(--ja-canvas,hsl(var(--background)))]"
        headerClassName="ja-stitch-header z-30 bg-card/100 px-4 py-0 backdrop-blur-none md:px-6"
        titleClassName="text-lg font-semibold tracking-tight"
        iconWrapperClassName="ja-stitch-tool-icon size-7 rounded-md border-0"
        showHeaderSeparator={false}
        contentClassName="flex min-h-0 flex-col bg-[var(--ja-canvas,hsl(var(--background)))] p-0"
        actions={headerActions}
        menuItems={[
          {
            id: 'sync-email',
            label: 'Sync email',
            icon: RefreshCwIcon,
            disabled: emailSync.isPending,
            onSelect: () => void handleSyncEmail(),
          },
          {
            id: 'export-excel',
            label: 'Export Excel',
            icon: DownloadIcon,
            disabled: exportExcel.isPending,
            onSelect: () => void handleExportExcel(),
          },
          ...(liveJobLabel
            ? [
                {
                  id: 'send-discovery',
                  label: 'Send to Discovery',
                  icon: SendIcon,
                  disabled: ingestBrowser.isPending,
                  onSelect: () => void handleSendToDiscovery(),
                },
              ]
            : []),
        ]}
        settingsItem={{
          id: 'ja-settings',
          label: 'Job Assistant settings',
          icon: SettingsIcon,
          onSelect: () => setTab('settings'),
        }}
      >
        {connectedGmail || actionToast ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 md:px-6">
            {connectedGmail ? (
              <JaStatusPill tone="success" className="max-w-[min(100%,16rem)]">
                Gmail · {connectedGmail}
              </JaStatusPill>
            ) : null}
            {actionToast ? (
              <span role="status" className="truncate text-xs font-medium text-foreground">
                {actionToast}
              </span>
            ) : null}
          </div>
        ) : null}

        <Tabs
          value={primary}
          onValueChange={handlePrimaryChange}
          className="ja-stitch-tabs flex min-h-0 flex-1 flex-col gap-0"
        >
          <TabsList
            variant="underline"
            aria-label="Job Assistant sections"
            className="ja-primary-tabs h-auto w-full max-w-none shrink-0 justify-start gap-6 overflow-x-auto"
          >
            <TabsTrigger value="applications" className="gap-1.5">
              Applications
              {reviewCount > 0 ? (
                <Badge
                  variant="secondary"
                  className="h-5 min-w-5 bg-amber-500/20 px-1.5 text-xs text-amber-700 dark:text-amber-300"
                  aria-label={`${reviewCount} items need review`}
                >
                  {reviewCount}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="discovery">
              Discover
            </TabsTrigger>
            <TabsTrigger value="dashboard">
              Insights
            </TabsTrigger>
            <TabsTrigger value="assistant">
              Assistant
            </TabsTrigger>
            <TabsTrigger value="profile">
              <span className="md:hidden">Profile</span>
              <span className="hidden md:inline">Profile &amp; Resumes</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="applications"
            className={JA_TAB_PANEL}
          >
            {tab === 'pipeline' ? (
              applications.isLoading ? (
                <AppLoadingSkeleton variant="tool" label="Applications" />
              ) : (
                <div className={`min-h-0 flex-1 overflow-hidden ${JA_PAGE_INSET}`}>
                  <KanbanBoard
                    applications={rows}
                    toolbarLead={
                      <JaSegmented
                        ariaLabel="Applications view"
                        value={isJaAppTab(tab) ? tab : 'pipeline'}
                        onChange={setTab}
                        options={[
                          {
                            value: 'pipeline',
                            icon: JA_SEGMENT_ICONS.board,
                            label: (
                              <>
                                <span className="md:hidden">Focus</span>
                                <span className="hidden md:inline">Board</span>
                              </>
                            ),
                          },
                          { value: 'list', icon: JA_SEGMENT_ICONS.list, label: 'List' },
                          {
                            value: 'review',
                            icon: JA_SEGMENT_ICONS.review,
                            label: 'Review',
                            badge: reviewCount,
                          },
                        ]}
                      />
                    }
                    onSelect={(id) => {
                      setSelectedId(id)
                    }}
                  />
                </div>
              )
            ) : null}
            {tab === 'list' || tab === 'review' ? (
              <div className={`flex shrink-0 ${JA_PAGE_INSET_X} pt-3`}>
                <JaSegmented
                  ariaLabel="Applications view"
                  value={isJaAppTab(tab) ? tab : 'pipeline'}
                  onChange={setTab}
                  options={[
                    {
                      value: 'pipeline',
                      icon: JA_SEGMENT_ICONS.board,
                      label: (
                        <>
                          <span className="md:hidden">Focus</span>
                          <span className="hidden md:inline">Board</span>
                        </>
                      ),
                    },
                    { value: 'list', icon: JA_SEGMENT_ICONS.list, label: 'List' },
                    { value: 'review', icon: JA_SEGMENT_ICONS.review, label: 'Review', badge: reviewCount },
                  ]}
                />
              </div>
            ) : null}
            {tab === 'list' ? (
              <div className="min-h-0 flex-1 overflow-auto">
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
              </div>
            ) : null}
            {tab === 'review' ? (
              <div className="min-h-0 flex-1 overflow-auto">
                <ReviewQueuePanel applications={rows} />
              </div>
            ) : null}
          </TabsContent>

          <TabsContent
            value="discovery"
            className={JA_TAB_PANEL}
          >
            <DiscoveryFeedPanel
              liveProgress={discoveryProgress}
              onSelectApplication={(appId) => setSelectedId(appId)}
            />
          </TabsContent>

          <TabsContent value="dashboard" className={`${JA_TAB_PANEL} overflow-auto`}>
            <DashboardPanel onSelectApplication={(id) => setSelectedId(id)} />
          </TabsContent>

          <TabsContent
            value="assistant"
            className={`${JA_TAB_PANEL} overflow-hidden`}
          >
            <div className="flex min-h-0 flex-1 flex-col">
              <ChatWorkspace railClassName="hidden md:flex md:w-[260px]" />
            </div>
          </TabsContent>

          <TabsContent value="profile" className={`${JA_TAB_PANEL} overflow-auto`}>
            <div className={`flex shrink-0 flex-wrap items-center gap-2 ${JA_PAGE_INSET_X} pt-3 pb-2`}>
              <JaSegmented
                ariaLabel="Profile sections"
                value={isJaProfileTab(tab) ? tab : 'profile'}
                onChange={setTab}
                options={[
                  { value: 'profile', label: 'Profile' },
                  { value: 'settings', label: 'Settings' },
                ]}
              />
            </div>
            {tab === 'settings' ? (
              <SettingsPanel />
            ) : (
              <>
                <ProfilePanel />
                <ResumePanel />
              </>
            )}
          </TabsContent>
        </Tabs>

        <QuickAddJobForm open={addOpen} onOpenChange={setAddOpen} />

        <ApplicationDetailDrawer
          application={selected}
          open={selectedId !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
        />
      </ToolPage>
      </div>
    </AuthGate>
  )
}
