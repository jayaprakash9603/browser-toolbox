import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { hostAllowed } from '@msim/shared/inline'
import type { FullTabMessage } from '@msim/shared/messages'
import { readSettings, saveSettings } from '@msim/storage/simulator-store'
import { isFirefoxRuntime } from '@/platform/browser'

import { setOverlayTabFraming } from '../responsiveViewerFraming'
import { clearOverlaySession, markOverlaySession } from './overlaySession'
import { SIMULATOR_OVERLAY_HOST, canOverlaySimulatorOnTab } from './overlayTypes'
import { syncMsimIdentityScript } from './identityScript'

import type { ExtensionMessage } from '@/core/messaging/types'

export { canOverlaySimulatorOnTab, SIMULATOR_OVERLAY_HOST }

const OPEN_MESSAGE: FullTabMessage = { __msimFull: 'open', consented: true }

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

async function allowInlineHost(host: string): Promise<void> {
  if (!host) return
  const settings = await readSettings()
  if (settings.inline.enabled && hostAllowed(host, settings.inline.hosts)) return
  await saveSettings({
    ...settings,
    inline: {
      enabled: true,
      hosts: settings.inline.hosts.includes(host) ? settings.inline.hosts : [...settings.inline.hosts, host],
    },
  })
}

async function sendOpen(tabId: number): Promise<boolean> {
  try {
    await chrome.tabs.sendMessage(tabId, OPEN_MESSAGE, { frameId: 0 })
    return true
  } catch {
    return false
  }
}

function triggerScriptFiles(): string[] {
  const scripts = chrome.runtime.getManifest().content_scripts ?? []
  const match = scripts.find(
    (script) =>
      (script.js ?? []).some((file) => file.includes('in-page-trigger')) ||
      (script.matches ?? []).some((pattern) => pattern === 'http://*/*' || pattern === 'https://*/*'),
  )
  return match?.js ?? []
}

async function ensureInPageHost(tabId: number): Promise<boolean> {
  if (await sendOpen(tabId)) return true
  const files = triggerScriptFiles()
  if (!files.length) return false
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files })
  } catch {
    return false
  }
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    if (await sendOpen(tabId)) return true
  }
  return false
}

export async function openSimulatorOverlay(
  tab: chrome.tabs.Tab,
  opts: { url: string; deviceId?: string; replace?: boolean },
): Promise<boolean> {
  if (tab.id == null) return false
  if (isFirefoxRuntime()) return false
  if (isRestrictedCaptureUrl(opts.url)) return false

  await allowInlineHost(hostOf(opts.url))
  await markOverlaySession(tab.id, {
    previewUrl: opts.url,
    deviceId: opts.deviceId,
  })
  await syncMsimIdentityScript()

  try {
    await setOverlayTabFraming(tab.id, true)
    const ok = await ensureInPageHost(tab.id)
    if (!ok) {
      await clearOverlaySession(tab.id)
      await syncMsimIdentityScript()
      await setOverlayTabFraming(tab.id, false)
    }
    return ok
  } catch (error) {
    console.warn('[simulator] in-page overlay failed', error)
    await clearOverlaySession(tab.id)
    await syncMsimIdentityScript()
    await setOverlayTabFraming(tab.id, false)
    return false
  }
}

export async function handleOverlayAction(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (message.type !== 'SIMULATOR_OVERLAY_ACTION') return null
  const tab = sender.tab
  if (message.action === 'closed') {
    if (tab?.id != null) {
      await clearOverlaySession(tab.id)
      await syncMsimIdentityScript()
      await setOverlayTabFraming(tab.id, false).catch(() => undefined)
    }
    return { ok: true }
  }
  return { ok: false, error: 'unsupported' }
}
