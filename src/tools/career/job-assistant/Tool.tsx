import {
  BarChart2Icon,
  Columns3Icon,
  CompassIcon,
  ListIcon,
  SettingsIcon,
  SparklesIcon,
  UserIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { useRouter } from '@/app/router'
import { ChatWorkspace } from '@/features/ai-chat/ChatWorkspace'
import { AuthGate } from '@/features/backend/AuthGate'
import { toolRegistry } from '@/core/registry'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { ToolPage } from '@/shared/components/ToolPage'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { useDeepLinkTab } from '@/shared/hooks/useDeepLinkTab'

import { ApplicationDetailDrawer } from './ApplicationDetailDrawer'
import { ApplicationListView } from './ApplicationListView'
import { useApplications } from './api'
import { KanbanBoard } from './KanbanBoard'
import { ProfilePanel } from './ProfilePanel'
import { QuickAddJobForm } from './QuickAddJobForm'
import { ResumePanel } from './ResumePanel'
import { DashboardPanel } from './dashboard/DashboardPanel'
import { DiscoveryFeedPanel } from './discovery/DiscoveryFeedPanel'
import { SettingsPanel } from './SettingsPanel'

const TOOL_ID = 'career.job-assistant'
const TABS = ['pipeline', 'list', 'discovery', 'dashboard', 'assistant', 'profile', 'settings'] as const
type TabId = (typeof TABS)[number]

export default function JobAssistantTool() {
  const tool = toolRegistry.getRegistered(TOOL_ID)
  const { path } = useRouter()
  const defaultTab: TabId = path.startsWith('/ai/assistant') ? 'assistant' : 'pipeline'
  const [tab, setTab] = useDeepLinkTab<TabId>('tab', TABS, defaultTab)
  const applications = useApplications()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const rows = applications.data?.data ?? []
  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? null,
    [rows, selectedId],
  )

  if (!tool) return null

  return (
    <AuthGate>
      <ToolPage tool={tool} contentClassName="flex min-h-0 flex-col p-0">
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as TabId)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList variant="attached" className="shrink-0 px-2">
            <TabsTrigger value="pipeline" className="gap-1">
              <Columns3Icon className="size-3.5" aria-hidden />
              Pipeline
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-1">
              <ListIcon className="size-3.5" aria-hidden />
              List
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
          <TabsContent value="pipeline" className="mt-0 min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col">
            {applications.isLoading ? (
              <AppLoadingSkeleton variant="tool" label="Applications" />
            ) : (
              <div className="min-h-0 flex-1 overflow-auto p-2">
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
          <TabsContent value="discovery" className="mt-0 min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col">
            <DiscoveryFeedPanel />
          </TabsContent>
          <TabsContent value="dashboard" className="mt-0 min-h-0 flex-1 overflow-auto">
            <DashboardPanel />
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