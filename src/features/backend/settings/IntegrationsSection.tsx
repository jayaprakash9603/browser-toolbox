import { CheckCircle2Icon, PlugIcon, TriangleAlertIcon } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ensureBackendHostAccess } from '@/features/backend/ensureBackendHostAccess'
import { useAuth, useBackend, useCapabilities } from '@/features/backend/hooks'
import { sendMessage } from '@/core/messaging'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import type { BackendPublicState } from '@/core/backend'
import { Link } from '@/app/router'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Switch } from '@/shared/components/ui/switch'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import { useToast } from '@/shared/components/toast/useToast'
import { SettingsGroup, SettingsRow, SettingsSubhead } from '@/app/pages/settings/ui'
import { LocalBackendPanel } from '@/features/backend/settings/LocalBackendPanel'

const DRAFT_URL_KEY = 'integrations.backend.url.draft'
const DEFAULT_DEV_URL = 'http://127.0.0.1:8080'

const CONNECTION_LABEL: Record<BackendPublicState['connection'], string> = {
  unconfigured: 'Backend not configured',
  connecting: 'Connecting…',
  connected_unauthenticated: 'Connected — sign in to continue',
  authenticated: 'Connected and signed in',
  degraded: 'Connected but degraded — retry from the header pill',
}

function connectionVariant(
  connection: BackendPublicState['connection'],
): 'default' | 'destructive' {
  if (connection === 'degraded' || connection === 'unconfigured') return 'destructive'
  return 'default'
}

export function BackendIntegrationsSection() {
  const { state, refresh } = useBackend()
  const { account, logout } = useAuth()
  const manifest = useCapabilities()
  const toast = useToast()

  const savedUrl = state.settings.baseUrl ?? ''
  const [draftUrl, setDraftUrl] = useState<string | null>(() => {
    if (savedUrl) return null
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(DRAFT_URL_KEY)
    }
    return null
  })
  const baseUrl = draftUrl ?? (savedUrl || DEFAULT_DEV_URL)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const persistDraft = (value: string) => {
    sessionStorage.setItem(DRAFT_URL_KEY, value)
  }

  const testConnection = async () => {
    setBusy(true)
    try {
      const normalized = await ensureBackendHostAccess(baseUrl)
      await sendMessage({ type: 'BACKEND_TEST_CONNECTION', baseUrl: normalized })
      toast.show(`Backend at ${normalized} is reachable.`, { variant: 'success' })
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Connection failed.', { variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const saveUrl = async () => {
    const trimmed = baseUrl.trim()
    if (!trimmed) {
      toast.show('Enter a backend URL first.', { variant: 'error' })
      return
    }
    setBusy(true)
    try {
      const normalized = await ensureBackendHostAccess(trimmed)
      setDraftUrl(normalized)
      const next = await sendMessageRequired<BackendPublicState>({
        type: 'BACKEND_CONFIGURE',
        baseUrl: normalized,
        requestPermission: false,
      })
      await refresh()
      sessionStorage.removeItem(DRAFT_URL_KEY)
      const msg = CONNECTION_LABEL[next.connection] ?? next.connection
      toast.show(`Saved & connected. ${msg}`, { variant: 'success' })
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Could not save URL.', { variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const clearCache = async () => {
    await sendMessage({ type: 'BACKEND_CLEAR' })
    await refresh()
    sessionStorage.removeItem(DRAFT_URL_KEY)
    setDraftUrl(DEFAULT_DEV_URL)
    toast.show('Backend cache cleared.', { variant: 'info' })
  }

  const modules = manifest ? Object.keys(manifest.modules).sort() : []

  const toggleModule = async (moduleId: string, enabled: boolean) => {
    const current = new Set(state.settings.disabledModules)
    if (enabled) current.delete(moduleId)
    else current.add(moduleId)
    await sendMessage({ type: 'BACKEND_SET_DISABLED_MODULES', modules: [...current] })
    await refresh()
  }

  const showSuccess = savedUrl && state.connection !== 'unconfigured' && state.connection !== 'degraded'

  return (
    <SettingsGroup
      id="integrations"
      icon={PlugIcon}
      title="Integrations"
      description="Optional backend for Job Assistant, AI and admin tools."
    >
      <div className="px-4 py-4">
        <Alert variant={connectionVariant(state.connection)} className="px-4 py-3.5">
          {showSuccess ? (
            <CheckCircle2Icon className="size-4 text-emerald-600" />
          ) : (
            <TriangleAlertIcon className="size-4" />
          )}
          <AlertTitle className="line-clamp-none">{CONNECTION_LABEL[state.connection]}</AlertTitle>
          <AlertDescription className="mt-1 space-y-2">
            {savedUrl ? (
              <span className="block break-all font-mono text-xs leading-relaxed">Stored URL: {savedUrl}</span>
            ) : (
              <span className="block leading-relaxed">
                Nothing saved yet. Use <strong className="font-medium">Save &amp; connect</strong> (not just Test).
              </span>
            )}
            {state.diagnostics.lastError ? (
              <span className="block leading-relaxed text-destructive">{state.diagnostics.lastError}</span>
            ) : null}
            {state.connection === 'connected_unauthenticated' ? (
              <span className="block">
                <Link to="/auth/register" className="text-primary underline-offset-2 hover:underline">
                  Register
                </Link>
                {' · '}
                <Link to="/auth/login" className="text-primary underline-offset-2 hover:underline">
                  Sign in
                </Link>
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      </div>

      <LocalBackendPanel state={state} candidateUrl={baseUrl} onRefresh={refresh} />

      <SettingsRow
        stacked
        label="Backend URL"
        description="API origin only — no /api path. Local dev: http://127.0.0.1:8080"
      >
        <Input
          value={baseUrl}
          onChange={(event) => {
            setDraftUrl(event.target.value)
            persistDraft(event.target.value)
          }}
          placeholder={DEFAULT_DEV_URL}
          spellCheck={false}
          autoComplete="off"
        />
      </SettingsRow>
      <SettingsRow label="Connection">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void testConnection()}
          >
            Test only
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void saveUrl()}>
            Save &amp; connect
          </Button>
        </div>
      </SettingsRow>
      <SettingsRow label="Account" description={account ? account.email : 'Not signed in — use Register after connecting.'}>
        {account ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild type="button" size="sm" variant="outline" className="h-8 px-3">
              <Link to="/account">View profile</Link>
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-8 px-3" onClick={() => void logout()}>
              Sign out
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button asChild type="button" size="sm" variant="default" className="h-8 px-3">
              <Link to="/auth/register">Register</Link>
            </Button>
            <Button asChild type="button" size="sm" variant="outline" className="h-8 px-3">
              <Link to="/auth/login">Sign in</Link>
            </Button>
          </div>
        )}
      </SettingsRow>
      {modules.length ? (
        <>
          <SettingsSubhead
            title="Modules advertised by the server"
            description="Turn a module off to hide its tools in this browser."
          />
          {modules.map((moduleId) => {
            const enabled = !state.settings.disabledModules.includes(moduleId)
            const entry = manifest?.modules[moduleId]
            return (
              <SettingsRow
                key={moduleId}
                label={moduleId}
                description={`Capabilities: ${entry?.capabilities.join(', ') || 'none'}`}
              >
                <Switch
                  checked={enabled}
                  onCheckedChange={(checked) => void toggleModule(moduleId, checked)}
                  aria-label={`${moduleId} module`}
                />
              </SettingsRow>
            )
          })}
        </>
      ) : null}
      <SettingsRow label="Clear backend data" description="Removes stored URL, encrypted refresh token and cached manifest.">
        <Button type="button" size="sm" variant="destructive" onClick={() => void clearCache()}>
          Clear cache
        </Button>
      </SettingsRow>
    </SettingsGroup>
  )
}