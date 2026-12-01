import { motion, useReducedMotion } from 'motion/react'
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchIcon, SettingsIcon } from 'lucide-react'

import { shouldShowAppShellHeader } from '@/app/layouts/appChrome'
import { LEGACY_TOOL_ROUTES } from '@/app/legacyToolRoutes'
import { Link, useRouter } from '@/app/router'
import { isCaptureViewerSearch } from '@/core/screenshot/viewerUrl'
import { isSimulatorStudioSearch } from '@/tools/design/responsive-viewer/studioUrl'
import { getToolComponent } from '@/app/toolComponents'
import { toolRegistry } from '@/core/registry'
import { getWorkspaceForTool } from '@/core/registry/workspaces'
import { WorkspaceHost } from '@/features/workspace/WorkspaceHost'
import { trackRecentTool } from '@/features/recent-tools/recentToolsService'
import { BackendProfileButton } from '@/features/backend/components/BackendProfileButton'
import { ConnectionPill } from '@/features/backend/components/ConnectionPill'
import { useBackend, useToolRegistryVersion } from '@/features/backend/hooks'
import { NetStatusIndicator } from '@/features/netmon/components/NetStatusIndicator'
import { PendingSyncChip } from '@/features/backend-sync/PendingSyncChip'
import { SiteAccessBar } from '@/features/site-access/SiteAccessBar'
import { TechStackButton } from '@/features/tech-stack/components/TechStackButton'
import {
  AppLoadingSkeleton,
  type AppLoadingSkeletonVariant,
} from '@/shared/components/AppLoadingSkeleton'
import { BrandLogo } from '@/shared/components/BrandLogo'
import { Button } from '@/shared/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'
import {
  consumeOpenCommandPalette,
  OPEN_COMMAND_PALETTE_EVENT,
  PANEL_OPEN_COMMAND_PALETTE_KEY,
} from '@/core/panel/navigationSession'
import { usePanelShortcuts } from '@/features/shortcuts/usePanelShortcuts'
import { useShortcutDisplay } from '@/features/shortcuts/useShortcutDisplay'
import { useShowToolAppHeader } from '@/shared/hooks/useSettings'
import { ErrorBoundary } from '@/shared/components/ErrorBoundary'

const HomePage = lazy(() => import('@/app/pages/HomePage'))
const ReportIssuePage = lazy(() => import('@/app/pages/ReportIssuePage'))
const HeaderProtectionToggles = lazy(() =>
  import('@/features/header/HeaderToggles').then((m) => ({ default: m.HeaderProtectionToggles })),
)
const SettingsPage = lazy(() => import('@/app/pages/SettingsPage'))
const KeyboardShortcutsPage = lazy(() => import('@/app/pages/settings/KeyboardShortcutsPage'))
const CategoryPage = lazy(() => import('@/app/pages/CategoryPage'))
const AllToolsPage = lazy(() => import('@/app/pages/AllToolsPage'))
const DevToolsPage = lazy(() => import('@/app/pages/DevToolsPage'))
const DevToolsInterceptorPage = lazy(() => import('@/app/pages/DevToolsInterceptorPage'))
const DevToolsSelectorStudioSidebarPage = lazy(
  () => import('@/app/pages/DevToolsSelectorStudioSidebarPage'),
)
const CommandPalette = lazy(() =>
  import('@/features/command-palette/CommandPalette').then((m) => ({ default: m.CommandPalette })),
)
const LoginPage = lazy(() =>
  import('@/features/backend/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('@/features/backend/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/features/backend/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  import('@/features/backend/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
)
const VerifyEmailPage = lazy(() =>
  import('@/features/backend/auth/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
)
const AccountWorkspaceRoute = lazy(() =>
  import('@/app/pages/account-workspace/AccountWorkspaceRoute').then((m) => ({
    default: m.AccountWorkspaceRoute,
  })),
)
const OnboardingPage = lazy(() =>
  import('@/features/backend/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
)

function isHomePath(path: string) {
  return path === '/' || path === ''
}

function scheduleIdle(callback: () => void): void {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(callback, { timeout: 3000 })
  } else {
    window.setTimeout(callback, 1500)
  }
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  const { path, search } = useRouter()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteMounted, setPaletteMounted] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  const { resolvePanelCommand, resolveGlobalCommand, forwardGlobalShortcut } = usePanelShortcuts()
  const searchShortcutLabel = useShortcutDisplay('panel-search')
  const showToolAppHeader = useShowToolAppHeader()
  const { state: backendState } = useBackend()

  useEffect(() => {
    scheduleIdle(() => {
      void import('@/features/command-palette/CommandPalette')
      void import('@/features/search/searchIndex').then((m) => m.warmSearchIndex())
      void import('@/app/routePreload').then((m) => m.preloadAppPages())
    })
  }, [])

  const openPalette = () => {
    setPaletteMounted(true)
    setPaletteOpen(true)
  }

  useEffect(() => {
    let active = true
    const openPaletteFromIntent = () => {
      void consumeOpenCommandPalette().then((open) => {
        if (open && active) openPalette()
      })
    }
    openPaletteFromIntent()
    const onSessionPalette = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string,
    ) => {
      if (area === 'session' && changes[PANEL_OPEN_COMMAND_PALETTE_KEY]?.newValue)
        openPaletteFromIntent()
    }
    chrome.storage?.onChanged.addListener(onSessionPalette)

    const onKey = (event: KeyboardEvent) => {
      const panelCommand = resolvePanelCommand(event)
      if (panelCommand === 'panel-search') {
        event.preventDefault()
        openPalette()
        return
      }
      const globalCommand = panelCommand ? null : resolveGlobalCommand(event)
      if (globalCommand === 'open-command-palette') {
        event.preventDefault()
        openPalette()
        return
      }
      if (!panelCommand && forwardGlobalShortcut(event)) {
        event.preventDefault()
      }
      if (event.key === 'Escape') setPaletteOpen(false)
    }
    const onOpenPaletteEvent = () => openPalette()
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenPaletteEvent)
    return () => {
      active = false
      chrome.storage?.onChanged.removeListener(onSessionPalette)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenPaletteEvent)
    }
  }, [resolvePanelCommand, resolveGlobalCommand, forwardGlobalShortcut])

  const toolRegistryRevision = useToolRegistryVersion()
  const tool = useMemo(
    () => toolRegistry.getAll().find((entry) => entry.route === path),
    [path, toolRegistryRevision],
  )

  useEffect(() => {
    if (tool) void trackRecentTool(tool.id)
  }, [tool])

  const motionKey = getWorkspaceForTool(tool?.id ?? LEGACY_TOOL_ROUTES[path] ?? '')?.id ?? path

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
  }, [motionKey])

  const content = renderRoute(path)
  // Dedicated DevTools panels (Interceptor) and Elements sidebar panes are chromeless.
  const captureFullPage = path === '/tools/screenshots/capture' && isCaptureViewerSearch(search)
  const simulatorStudio = path === '/tools/design/responsive-viewer' && isSimulatorStudioSearch(search)
  const chromeless =
    path === '/devtools/interceptor' ||
    path === '/devtools/selector-studio-sidebar' ||
    captureFullPage ||
    simulatorStudio
  const showAppHeader = shouldShowAppShellHeader(path, {
    chromeless,
    showToolAppHeader,
  })

  return (
    // `relative` + `overflow-clip`: absolutely positioned descendants (e.g. `sr-only` status text) would otherwise
    // resolve against <body> and grow the document, adding a second scrollbar and blank space under the panel.
    <div className="relative flex h-full flex-col overflow-clip bg-background">
      {showAppHeader && (
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md @[360px]:px-4">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 rounded-md pr-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('home.title')}
          >
            <BrandLogo size={26} />
          </Link>
          <div className="flex-1" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-[var(--density-control-h)] gap-1.5 px-2 font-normal text-muted-foreground"
                aria-label={t('nav.openCommandPalette')}
                aria-keyshortcuts="Control+K Meta+K"
                onClick={openPalette}
              >
                <SearchIcon className="size-4" />
                <kbd className="rounded border bg-muted px-1.5 font-sans text-[10px] leading-5 font-medium">
                  {searchShortcutLabel}
                </kbd>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t('nav.commandPalette')}</TooltipContent>
          </Tooltip>
          {isHomePath(path) && <NetStatusIndicator />}
          <ConnectionPill />
          <PendingSyncChip />
          <Suspense fallback={<span aria-hidden className="w-16 shrink-0" />}>
            <HeaderProtectionToggles />
          </Suspense>
          <TechStackButton />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild variant="ghost" size="icon" aria-label={t('nav.settings')}>
                <Link to="/settings">
                  <SettingsIcon className="size-[18px]" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t('nav.settings')}</TooltipContent>
          </Tooltip>
          {backendState.connection === 'authenticated' && backendState.account ? (
            <BackendProfileButton account={backendState.account} />
          ) : null}
        </header>
      )}

      <main
        ref={mainRef}
        tabIndex={-1}
        className="@container relative min-h-0 min-w-0 flex-1 overflow-clip outline-none"
      >
        <ErrorBoundary resetKey={path} showHomeLink>
          <Suspense
            fallback={
              <AppLoadingSkeleton variant={getLoadingVariant(path)} label={t('nav.loading')} />
            }
          >
            <motion.div
              key={motionKey}
              className="h-full"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.15, ease: 'easeOut' }}
            >
              {content}
            </motion.div>
          </Suspense>
        </ErrorBoundary>
      </main>

      {paletteMounted && (
        <Suspense fallback={null}>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        </Suspense>
      )}
      {children}
    </div>
  )
}

function renderRoute(path: string) {
  if (path === '/' || path === '') return <HomePage />
  if (path === '/report-issue') return <ReportIssuePage />
  if (path === '/settings#appearance') return <AccountWorkspaceRoute path="/account/appearance" />
  if (path === '/settings') return <AccountWorkspaceRoute path={path} toolbox={<SettingsPage />} />
  if (path === '/account' || path.startsWith('/account/')) {
    return <AccountWorkspaceRoute path={path} />
  }
  if (path === '/auth/login') return <LoginPage />
  if (path === '/auth/register') return <RegisterPage />
  if (path === '/auth/forgot') return <ForgotPasswordPage />
  if (path === '/auth/reset') return <ResetPasswordPage />
  if (path === '/auth/verify') return <VerifyEmailPage />
  if (path === '/auth/onboarding') return <OnboardingPage />
  if (path.startsWith('/ai/assistant')) return renderTool('career.job-assistant')
  if (path.startsWith('/career/job-assistant')) return renderTool('career.job-assistant')
  if (path === '/admin' || path.startsWith('/admin/')) return renderTool('admin.console')
  if (path === '/settings/keyboard-shortcuts') {
    return <AccountWorkspaceRoute path={path} toolbox={<KeyboardShortcutsPage />} />
  }
  if (path === '/favorites') return <HomePage section="favorites" />
  if (path === '/recent') return <HomePage section="recent" />
  if (path === '/tools') return <AllToolsPage />
  if (path === '/devtools') return <DevToolsPage />
  if (path === '/devtools/interceptor') return <DevToolsInterceptorPage />
  if (path === '/devtools/selector-studio-sidebar') return <DevToolsSelectorStudioSidebarPage />
  const legacyToolId = LEGACY_TOOL_ROUTES[path]
  if (legacyToolId) return renderTool(legacyToolId)
  const categoryMatch = path.match(/^\/categories\/([\w-]+)$/)
  if (categoryMatch) return <CategoryPage categoryId={categoryMatch[1]} />
  const tool = toolRegistry.getAll().find((entry) => entry.route === path)
  if (tool) return renderTool(tool.id)
  return <HomePage />
}

function renderTool(toolId: string) {
  const workspace = getWorkspaceForTool(toolId)
  const body = <ToolHost toolId={toolId} />
  if (!workspace) return body
  return (
    <WorkspaceHost workspace={workspace} activeToolId={toolId}>
      {body}
    </WorkspaceHost>
  )
}

function getLoadingVariant(path: string): AppLoadingSkeletonVariant {
  if (path === '/report-issue') return 'settings'
  if (path === '/settings' || path === '/settings/keyboard-shortcuts' || path === '/account' || path.startsWith('/account/'))
    return 'settings'
  if (path.startsWith('/auth/')) return 'settings'
  if (path === '/favorites' || path === '/recent' || path === '/tools') return 'collection'
  if (
    path === '/devtools' ||
    path === '/devtools/interceptor' ||
    path === '/devtools/selector-studio-sidebar'
  )
    return 'category'
  if (path in LEGACY_TOOL_ROUTES) return 'tool'
  if (/^\/categories\/[\w-]+$/.test(path)) return 'category'
  if (toolRegistry.getAll().some((tool) => tool.route === path)) return 'tool'
  return 'home'
}

/** These ask for all-sites access themselves, so a per-tab prompt would only duplicate it. */
const TOOLS_WITH_OWN_ACCESS_PROMPT = new Set(['privacy.ad-blocker', 'api.http-interceptor'])

function ToolHost({ toolId }: { toolId: string }) {
  const tool = toolRegistry.get(toolId)
  if (!tool) return <HomePage />
  const Component = getToolComponent(toolId, tool.loader)
  const readsPage =
    !TOOLS_WITH_OWN_ACCESS_PROMPT.has(toolId) &&
    tool.capabilities.some((c) => c === 'PAGE_ACCESS' || c === 'CONTENT_SCRIPT')
  // eslint-disable-next-line react-hooks/static-components
  const body = <Component />
  if (!readsPage) return body
  return (
    <div className="flex h-full flex-col">
      <SiteAccessBar />
      <div className="min-h-0 flex-1">{body}</div>
    </div>
  )
}
