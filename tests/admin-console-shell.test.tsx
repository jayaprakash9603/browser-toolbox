import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

import { RouterProvider } from '@/app/router'
import type { BackendAccountSnapshot, BackendPublicState } from '@/core/backend'
import { AdminNav } from '@/features/admin-console/AdminNav'
import { AdminShell } from '@/features/admin-console/AdminShell'
import { AdminStepUpProvider } from '@/features/admin-console/AdminStepUp'
import { adminNavIdForPath, ADMIN_NAV_ITEMS, isAdminConsolePath } from '@/features/admin-console/nav'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

const account: BackendAccountSnapshot = {
  id: 'u1',
  email: 'admin@example.com',
  displayName: 'Ada Admin',
  verified: true,
  roles: ['admin'],
  avatarUrl: 'https://lh3.googleusercontent.com/photo',
  avatarUploaded: false,
}

const hooks = vi.hoisted(() => ({
  request: vi.fn(async () => ({ status: 200, headers: {}, body: '{}' })),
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
  useToolAvailability: () => ({ status: 'available' }),
  useToolRegistryVersion: () => 0,
}))

vi.mock('@/features/backend/BackendContext', () => ({
  useBackendContext: () => ({
    request: hooks.request,
    refresh: vi.fn(),
    state: {
      connection: hooks.auth.connection,
      account: hooks.auth.account,
      settings: { baseUrl: 'http://127.0.0.1:8080', disabledModules: [] },
    },
  }),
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

describe('admin nav', () => {
  it('lists every Admin Center section', () => {
    renderWithApp(<AdminNav path="/admin" />)
    expect(ADMIN_NAV_ITEMS).toHaveLength(8)
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '#/admin')
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '#/admin/users')
    expect(screen.getByRole('link', { name: 'Permissions' })).toHaveAttribute('href', '#/admin/permissions')
    expect(screen.getByRole('navigation', { name: 'Admin Center' })).toBeInTheDocument()
  })

  it('maps nested routes onto the matching section', () => {
    expect(adminNavIdForPath('/admin')).toBe('overview')
    expect(adminNavIdForPath('/admin/users')).toBe('users')
    expect(adminNavIdForPath('/admin/runtime')).toBe('runtime')
    expect(isAdminConsolePath('/admin/flags')).toBe(true)
    expect(isAdminConsolePath('/account')).toBe(false)
  })

  it('exposes aria-labels on the compact icon rail', () => {
    renderWithApp(<AdminNav path="/admin/modules" compact />)
    expect(screen.getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('AdminShell', () => {
  it('opens the mobile nav sheet from the hamburger and shows the Google profile photo', async () => {
    const user = userEvent.setup()
    hooks.auth.account = account
    hooks.auth.isAuthenticated = true
    hooks.auth.connection = 'authenticated'
    window.location.hash = '#/admin'
    renderWithApp(
      <AdminStepUpProvider>
        <AdminShell>
          <p>admin body</p>
        </AdminShell>
      </AdminStepUpProvider>,
    )

    expect(screen.getByRole('button', { name: 'Open admin menu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Account: admin@example.com' })).toBeInTheDocument()
    const photos = document.querySelectorAll('img[src="https://lh3.googleusercontent.com/photo"]')
    expect(photos.length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Open admin menu' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Feature flags' }).length).toBeGreaterThan(0)
    expect(screen.getByText('admin body')).toBeInTheDocument()
  })
})
