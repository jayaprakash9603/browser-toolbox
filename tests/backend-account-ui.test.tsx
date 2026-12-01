import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

import { RouterProvider } from '@/app/router'
import type { BackendAccountSnapshot, BackendPublicState } from '@/core/backend'
import { AccountManagementPage } from '@/app/pages/account-workspace/AccountManagementPage'
import { SecurityPrivacyPage } from '@/app/pages/account-workspace/SecurityPrivacyPage'
import { AccountPage } from '@/features/backend/account/AccountPage'
import { LoginPage } from '@/features/backend/auth/LoginPage'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { BackendProfileButton } from '@/features/backend/components/BackendProfileButton'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

const account: BackendAccountSnapshot = {
  id: 'u1',
  email: 'seva@example.com',
  displayName: 'Sevastiyan Popov',
  verified: false,
  roles: ['user'],
  avatarUrl: null,
  avatarUploaded: false,
}

const hooks = vi.hoisted(() => ({
  logout: vi.fn(async () => undefined),
  syncAccount: vi.fn(async () => undefined),
  login: vi.fn(async () => undefined),
  loginWithGoogle: vi.fn(async () => undefined),
  request: vi.fn(),
  auth: {
    account: null as BackendAccountSnapshot | null,
    isAuthenticated: false,
    connection: 'unconfigured' as BackendPublicState['connection'],
  },
  backend: {
    connection: 'unconfigured' as BackendPublicState['connection'],
    baseUrl: null as string | null,
  },
}))

vi.mock('@/tools/career/job-assistant/api', () => ({
  useFullProfile: () => ({ data: { skills: [], extra: {} }, isLoading: false }),
  useDetailedResumes: () => ({ data: [], isLoading: false }),
  useEmailSyncStatus: () => ({ data: { accounts: [] }, isLoading: false }),
  useUpdateFullProfile: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('@/features/backend/hooks', () => ({
  useAuth: () => ({
    account: hooks.auth.account,
    session: hooks.auth.isAuthenticated ? { verified: true } : null,
    connection: hooks.auth.connection,
    login: hooks.login,
    loginWithGoogle: hooks.loginWithGoogle,
    logout: hooks.logout,
    register: vi.fn(),
    syncAccount: hooks.syncAccount,
    isAuthenticated: hooks.auth.isAuthenticated,
  }),
  useBackend: () => ({
    state: {
      connection: hooks.backend.connection,
      wasConnected: hooks.backend.connection !== 'unconfigured',
      manifest: null,
      configVersion: null,
      session: hooks.auth.isAuthenticated ? { verified: true } : null,
      account: hooks.auth.account,
      settings: { baseUrl: hooks.backend.baseUrl, disabledModules: [] },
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
  hooks.logout.mockReset()
  hooks.syncAccount.mockReset()
  hooks.login.mockReset()
  hooks.loginWithGoogle.mockReset()
  hooks.request.mockReset()
  hooks.auth.account = null
  hooks.auth.isAuthenticated = false
  hooks.auth.connection = 'unconfigured'
  hooks.backend.connection = 'unconfigured'
  hooks.backend.baseUrl = null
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

describe('BackendProfileButton', () => {
  it('opens an account card with profile, settings, and sign out', async () => {
    const user = userEvent.setup()
    renderWithApp(<BackendProfileButton account={account} />)

    await user.click(screen.getByRole('button', { name: 'Account: seva@example.com' }))

    expect(await screen.findByRole('link', { name: 'View profile' })).toHaveAttribute(
      'href',
      '#/account',
    )
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#/settings')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByText('seva@example.com')).toBeInTheDocument()
    expect(screen.getAllByText('Sevastiyan Popov').length).toBeGreaterThan(0)
  })

  it('signs out and returns home', async () => {
    const user = userEvent.setup()
    renderWithApp(<BackendProfileButton account={account} />)

    await user.click(screen.getByRole('button', { name: 'Account: seva@example.com' }))
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))

    await waitFor(() => expect(hooks.logout).toHaveBeenCalledTimes(1))
    expect(window.location.hash).toBe('#/')
  })
})

describe('AccountPage', () => {
  it('asks to connect when no backend URL is saved', () => {
    renderWithApp(<AccountPage />)
    expect(screen.getByRole('heading', { name: 'Connect a backend' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Integrations' })).toHaveAttribute(
      'href',
      '#/settings#integrations',
    )
  })

  it('asks to sign in when the backend is online without a session', () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'connected_unauthenticated'
    hooks.auth.connection = 'connected_unauthenticated'
    renderWithApp(<AccountPage />)
    expect(screen.getByRole('heading', { name: 'Sign in to continue' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '#/auth/login')
  })

  it('renders the workspace overview when authenticated', async () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'authenticated'
    hooks.auth.connection = 'authenticated'
    hooks.auth.isAuthenticated = true
    hooks.auth.account = account
    hooks.request.mockImplementation(async (message: { path: string }) => {
      if (message.path === '/api/v1/users/me') {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({
            id: 'u1',
            email: 'seva@example.com',
            display_name: 'Sevastiyan Popov',
            verified: false,
            status: 'active',
            roles: ['user'],
            permissions: [],
            must_change_password: false,
            created_at: '2026-01-15T12:00:00.000Z',
            last_login_at: '2026-11-27T10:00:00.000Z',
            avatar_url: null,
            avatar_uploaded: false,
          }),
        }
      }
      if (message.path.startsWith('/api/v1/auth/sessions') || message.path.startsWith('/api/v1/notifications')) {
        return { status: 200, headers: {}, body: '[]' }
      }
      return { status: 200, headers: {}, body: '{}' }
    })

    renderWithApp(<AccountPage />)

    expect(await screen.findByRole('heading', { name: 'Sevastiyan Popov' })).toBeInTheDocument()
    expect(screen.getAllByText('seva@example.com').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '#/account/personal')
    expect(screen.getAllByRole('link', { name: 'Profile Overview' }).length).toBeGreaterThan(0)
  })
})

describe('AccountAvatar', () => {
  it('renders a photo when Google or an uploaded URL is present', () => {
    renderWithApp(
      <AccountAvatar account={{ ...account, avatarUrl: 'https://example.com/photo.png' }} />,
    )
    const photo = document.querySelector('img')
    expect(photo).toHaveAttribute('src', 'https://example.com/photo.png')
    expect(photo).toHaveAttribute('referrerpolicy', 'no-referrer')
  })
})

describe('SecurityPrivacyPage', () => {
  it('lists sessions and keeps 2FA disabled', async () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'authenticated'
    hooks.auth.connection = 'authenticated'
    hooks.auth.isAuthenticated = true
    hooks.auth.account = account
    hooks.request.mockImplementation(async (message: { path: string }) => {
      if (message.path === '/api/v1/auth/sessions') {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify([
            {
              id: 's1',
              current: true,
              remember: true,
              created_at: '2026-11-01T00:00:00.000Z',
              last_seen_at: '2026-11-27T10:00:00.000Z',
              expires_at: '2026-12-01T00:00:00.000Z',
              user_agent: 'Chrome',
            },
          ]),
        }
      }
      return { status: 200, headers: {}, body: '[]' }
    })

    renderWithApp(<SecurityPrivacyPage />)
    expect(await screen.findByText('Chrome')).toBeInTheDocument()
    expect(screen.getByText('This device')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Not available' })).toBeDisabled()
  })
})

describe('AccountManagementPage', () => {
  it('shows account status and a danger zone without fake billing', async () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'authenticated'
    hooks.auth.connection = 'authenticated'
    hooks.auth.isAuthenticated = true
    hooks.auth.account = account
    hooks.request.mockImplementation(async (message: { path: string }) => {
      if (message.path === '/api/v1/users/me') {
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({
            id: 'u1',
            email: 'seva@example.com',
            display_name: 'Sevastiyan Popov',
            verified: false,
            status: 'active',
            roles: ['user'],
            permissions: [],
            must_change_password: false,
            created_at: null,
            last_login_at: null,
          }),
        }
      }
      return { status: 200, headers: {}, body: '{}' }
    })

    renderWithApp(<AccountManagementPage />)
    expect(await screen.findByRole('heading', { name: 'Account Management' })).toBeInTheDocument()
    expect(screen.getByText('active')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Danger Zone' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument()
    expect(screen.queryByText(/\$19/)).not.toBeInTheDocument()
  })
})

describe('LoginPage', () => {
  it('renders a labeled sign-in form with a remember-me control', () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'connected_unauthenticated'
    renderWithApp(<LoginPage />)

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByLabelText('Keep me signed in')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '#/auth/register',
    )
  })

  it('shows Continue with Google when the backend advertises Google sign-in', async () => {
    hooks.backend.baseUrl = 'http://127.0.0.1:8080'
    hooks.backend.connection = 'connected_unauthenticated'
    hooks.request.mockResolvedValue({
      status: 200,
      headers: {},
      body: JSON.stringify({ methods: ['password', 'google'] }),
    })
    renderWithApp(<LoginPage />)
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeEnabled()
  })
})
