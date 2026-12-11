import { useEffect, useState } from 'react'

import {
  getAdblockState,
  hostnameFromUrl,
  isAllowlisted,
  toggleAllowlistHost,
  updateAdblockState,
  type AdblockState,
} from '@/core/adblock'
import { requestPermissionsFromGesture } from '@/core/permissions/gestureAccess'
import { getAdblockRuntimeProfile } from '@/platform/adblock/runtime'
import { extensionApi } from '@/platform/browser'
import { Button } from '@/shared/components/ui/button'

const REFUSED_MESSAGE =
  'Allow access to all sites so the ad blocker can work. Nothing is blocked until you allow it.'

async function activeTabUrl(): Promise<string | null> {
  const [tab] = (await extensionApi()?.tabs?.query({ active: true, currentWindow: true })) ?? []
  return tab?.url ?? null
}

export function AdblockPopup() {
  const [state, setState] = useState<AdblockState | null>(null)
  const [siteHost, setSiteHost] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const profile = getAdblockRuntimeProfile()

  const refresh = async () => {
    const next = await getAdblockState()
    const url = await activeTabUrl()
    setState(next)
    setSiteHost(url ? hostnameFromUrl(url) : null)
    return { next, url }
  }

  useEffect(() => {
    void refresh()
  }, [])

  if (!state) return null

  const siteUrlPaused = Boolean(siteHost && isAllowlisted(state.allowlist, `https://${siteHost}/`))

  const onToggleMaster = () => {
    if (state.enabled) {
      setBusy(true)
      void updateAdblockState({ enabled: false })
        .then(refresh)
        .finally(() => setBusy(false))
      return
    }
    const request: chrome.permissions.Permissions = profile.kind === 'mobile_firefox'
      ? { origins: ['<all_urls>'], permissions: ['webRequest'] }
      : { origins: ['<all_urls>'] }
    const granted = requestPermissionsFromGesture(request)
    setBusy(true)
    void granted
      .then(async (ok) => {
        if (!ok) {
          setMessage(REFUSED_MESSAGE)
          return
        }
        setMessage(null)
        await updateAdblockState({ enabled: true })
        await refresh()
      })
      .finally(() => setBusy(false))
  }

  const onToggleSite = () => {
    if (!siteHost) return
    setBusy(true)
    void toggleAllowlistHost(siteHost)
      .then(refresh)
      .finally(() => setBusy(false))
  }

  const openPanel = () => {
    void extensionApi()?.tabs?.create({ url: extensionApi()!.runtime.getURL('index.html') })
  }

  return (
    <main className="flex w-[300px] flex-col gap-3 p-4 text-sm">
      <header className="flex items-center justify-between">
        <h1 className="text-base font-semibold">Ad Blocker</h1>
        <span
          className={state.enabled ? 'text-xs font-medium text-emerald-600' : 'text-xs text-muted-foreground'}
          data-testid="adblock-status"
        >
          {state.enabled ? 'On' : 'Off'}
        </span>
      </header>

      <Button onClick={onToggleMaster} disabled={busy} aria-pressed={state.enabled}>
        {state.enabled ? 'Turn off ad blocker' : 'Turn on ad blocker'}
      </Button>

      {message && (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      )}

      {state.enabled && siteHost && (
        <div className="flex items-center justify-between gap-2 rounded-md border p-2">
          <span className="min-w-0 truncate text-xs" title={siteHost}>
            {siteHost}
          </span>
          <Button size="sm" variant="outline" onClick={onToggleSite} disabled={busy}>
            {siteUrlPaused ? 'Resume here' : 'Pause here'}
          </Button>
        </div>
      )}

      {profile.kind === 'mobile_firefox' && (
        <p className="text-xs text-muted-foreground">
          On Firefox for Android, blocking uses the built-in lists. Some ads inside apps and
          server-side video ads cannot be blocked.
        </p>
      )}

      <Button variant="ghost" size="sm" onClick={openPanel}>
        Open One Panel
      </Button>
    </main>
  )
}
