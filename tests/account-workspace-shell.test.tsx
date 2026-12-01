import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

import { AccountWorkspaceNav } from '@/app/pages/account-workspace/AccountWorkspaceNav'
import { AccountWorkspaceShell } from '@/app/pages/account-workspace/AccountWorkspaceShell'
import {
  WORKSPACE_NAV_ITEMS,
  workspaceNavIdForPath,
} from '@/app/pages/account-workspace/nav'
import { RouterProvider } from '@/app/router'
import type { BackendAccountSnapshot, BackendPublicState } from '@/core/backend'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

const account: BackendAccountSnapshot = {
  id: 'u1',
  email: 'seva@example.com',
  displayName: 'Sevastiyan Popov',
  verified: true,
  roles: ['user'],
  avatarUrl: null,
  avatarUploaded: false,
}

const hooks = vi.hoisted(() => ({
  request: vi.fn(async () => ({ status: 200, headers: {}, body: '[]' })),
  auth: {
    account: null as BackendAccountSnapshot | null,
    isAuthenticated: false,
    connection: 'unconfigured' as BackendPublicState['connection'],
  },
}))

vi.mock('@/features/backend/hooks', () => ({
  useAuth: () => ({
    account: hooks.auth.account,
    session: hooks.auth.isAuthenticated ? { verified: true } : null,
    connection: hooks.auth.connection,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
    syncAccount: vi.fn(),
    isAuthenticated: hooks.auth.isAuthenticated,
  }),
  useBackend: () => ({
    state: {
      connection: hooks.auth.connection,
      wasConnected: true,
      manifest: null,
      configVersion: null,
      session: hooks.auth.isAuthenticated ? { verified: true } : null,
      account: hooks.auth.account,
      settings: { baseUrl: 'http://127.0.0.1:8080', disabledModules: [] },
      pendingOutbox: 0,
      diagnostics: { lastError: null, log: [] },
    },
    request: hooks.request,
    refresh: vi.fn(),
  }),
  useCapabilities: () => null,
  useFeatureFlag: () => false,
  useToolAvailability: () => undefined,
  useToolRegistryVersion: () => 0,
}))

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'hasPointerCapture', {
    configurable: true,
    value: () => false,
  })
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
    configurable: true,
    value: () => undefined,
  })
  Object.defineProperty(HTMLElement.prototype, 'releasePointerCapture', {
    configurable: true,
    value: () => undefined,
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: () => undefined,
  })
})

afterEach(() => {
  cleanup()
  hooks.auth.account = null
  hooks.auth.isAuthenticated = false
  hooks.auth.connection = 'unconfigured'
  window.location.hash = '#/'
})

function renderWithApp(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <RouterProvider>{ui}</RouterProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

describe('AccountWorkspaceNav', () => {
  it('lists every workspace section including Toolbox', () => {
    renderWithApp(<AccountWorkspaceNav path="/account" />)
    expect(WORKSPACE_NAV_ITEMS).toHaveLength(12)
    expect(screen.getByRole('link', { name: 'Toolbox' })).toHaveAttribute('href', '#/settings')
    expect(screen.getByRole('link', { name: 'Appearance' })).toHaveAttribute(
      'href',
      '#/account/appearance',
    )
  })

  it('maps settings appearance bookmarks onto the appearance page', () => {
    expect(workspaceNavIdForPath('/settings#appearance')).toBe('appearance')
    expect(workspaceNavIdForPath('/settings')).toBe('toolbox')
    expect(workspaceNavIdForPath('/account/security')).toBe('security')
  })

  it('marks the matching labeled item as the current page', () => {
    renderWithApp(<AccountWorkspaceNav path="/account/management" />)
    expect(screen.getByRole('link', { name: 'Account Management' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Profile Overview' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('navigation', { name: 'Account sections' })).toBeInTheDocument()
  })

  it('exposes aria-labels on the compact icon rail', () => {
    renderWithApp(<AccountWorkspaceNav path="/account" compact />)
    expect(screen.getByRole('link', { name: 'Profile Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Toolbox' })).toHaveAttribute('href', '#/settings')
  })
})

describe('AccountWorkspaceShell', () => {
  it('opens the mobile nav sheet from the hamburger', async () => {
    const user = userEvent.setup()
    hooks.auth.account = account
    hooks.auth.isAuthenticated = true
    hooks.auth.connection = 'authenticated'
    window.location.hash = '#/account'
    renderWithApp(
      <AccountWorkspaceShell>
        <p>workspace body</p>
      </AccountWorkspaceShell>,
    )

    expect(screen.getByRole('button', { name: 'Open account menu' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open command palette' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'One Panel' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Job Preferences' }).length).toBeGreaterThan(0)
    expect(screen.getByText('workspace body')).toBeInTheDocument()
  })
})
