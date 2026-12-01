// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

import { RouterProvider } from '@/app/router'
import { registerModules } from '@/modules'
import i18n from '@/i18n'
import { TooltipProvider } from '@/shared/components/ui/tooltip'
import JobAssistantTool from '@/tools/career/job-assistant/Tool'

vi.mock('@/features/backend/AuthGate', () => ({
  AuthGate: ({ children }: { children: ReactNode }) => children,
}))

vi.mock('@/features/ai-chat/ChatWorkspace', () => ({
  ChatWorkspace: () => <div>Assistant panel</div>,
}))

vi.mock('@/tools/career/job-assistant/KanbanBoard', () => ({
  KanbanBoard: ({ toolbarLead }: { toolbarLead?: ReactNode }) => (
    <div>
      {toolbarLead}
      Kanban board
    </div>
  ),
}))

vi.mock('@/tools/career/job-assistant/ApplicationListView', () => ({
  ApplicationListView: () => <div>List view</div>,
}))

vi.mock('@/tools/career/job-assistant/ReviewQueuePanel', () => ({
  ReviewQueuePanel: () => <div>Review panel</div>,
}))

vi.mock('@/tools/career/job-assistant/ApplicationDetailDrawer', () => ({
  ApplicationDetailDrawer: () => null,
}))

vi.mock('@/tools/career/job-assistant/discovery/DiscoveryFeedPanel', () => ({
  DiscoveryFeedPanel: () => <div>Discovery panel</div>,
}))

vi.mock('@/tools/career/job-assistant/dashboard/DashboardPanel', () => ({
  DashboardPanel: () => <div>Insights panel</div>,
}))

vi.mock('@/tools/career/job-assistant/ProfilePanel', () => ({
  ProfilePanel: () => <div>Profile panel</div>,
}))

vi.mock('@/tools/career/job-assistant/ResumePanel', () => ({
  ResumePanel: () => <div>Resume panel</div>,
}))

vi.mock('@/tools/career/job-assistant/SettingsPanel', () => ({
  SettingsPanel: () => <div>Settings panel</div>,
}))

vi.mock('@/tools/web/tabMessaging', () => ({
  sendToActiveTab: vi.fn(),
}))

vi.mock('@/tools/career/job-assistant/api', () => ({
  useApplications: () => ({ data: { data: [] }, isLoading: false }),
  useReviewQueue: () => ({ data: [{ id: 'r1' }] }),
  useEmailReviewQueue: () => ({ data: [{ id: 'e1' }, { id: 'e2' }] }),
  useEmailSyncStatus: () => ({ data: { accounts: [] } }),
  useExportExcel: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTriggerEmailSync: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useLiveJobAssistantSync: () => ({ liveTab: null, activityLabel: null, discoveryProgress: null }),
  useCreateApplication: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useQuickAddJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('@/tools/career/job-assistant/discovery/api', () => ({
  useIngestBrowserJobs: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

function renderTool() {
  return render(
    <TooltipProvider>
      <I18nextProvider i18n={i18n}>
        <RouterProvider>
          <JobAssistantTool />
        </RouterProvider>
      </I18nextProvider>
    </TooltipProvider>,
  )
}

describe('Job Assistant Stitch shell', () => {
  beforeAll(() => {
    registerModules()
  })

  afterEach(() => {
    cleanup()
    window.location.hash = ''
  })

  it('shows five primary underline tabs and Applications sub-views', () => {
    renderTool()
    const nav = screen.getByRole('tablist', { name: 'Job Assistant sections' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Applications/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Discover' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Insights' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Assistant' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Profile/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Pipeline' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Focus|Board/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'List' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Review/ })).toBeInTheDocument()
    expect(screen.getByText('Kanban board')).toBeInTheDocument()
  })

  it('opens List and Review from the Applications segmented control', async () => {
    const user = userEvent.setup()
    renderTool()
    await user.click(screen.getByRole('tab', { name: 'List' }))
    expect(screen.getByText('List view')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Review/ }))
    expect(screen.getByText('Review panel')).toBeInTheDocument()
  })

  it('switches primary tabs to Discover, Insights, Assistant, and Profile', async () => {
    const user = userEvent.setup()
    renderTool()
    await user.click(screen.getByRole('tab', { name: 'Discover' }))
    expect(screen.getByText('Discovery panel')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Insights' }))
    expect(screen.getByText('Insights panel')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Assistant' }))
    expect(screen.getByText('Assistant panel')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Profile/ }))
    expect(screen.getByText('Profile panel')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Settings' }))
    expect(screen.getByText('Settings panel')).toBeInTheDocument()
  })

  it('opens Add Job from the header action', async () => {
    const user = userEvent.setup()
    renderTool()
    await user.click(screen.getByRole('button', { name: 'Add Job' }))
    expect(screen.getByRole('heading', { name: 'Add job' })).toBeInTheDocument()
  })

  it.each([
    ['list', 'List view'],
    ['review', 'Review panel'],
    ['settings', 'Settings panel'],
  ] as const)('maps ?tab=%s onto the nested Stitch segment', (tab, panel) => {
    window.location.hash = `#/career/job-assistant?tab=${tab}`
    renderTool()
    expect(screen.getByText(panel)).toBeInTheDocument()
    if (tab === 'list' || tab === 'review') {
      expect(screen.getByRole('tab', { name: /Applications/ })).toHaveAttribute('aria-selected', 'true')
    } else {
      expect(screen.getByRole('tab', { name: /Profile & Resumes/ })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      expect(screen.getByRole('tab', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true')
    }
  })
})
