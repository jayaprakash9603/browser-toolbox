import type { ExtensionMessage } from '@/core/messaging/types'
import { createLogger } from '@/core/logging'
import { originPatternForUrl, requestPermissions } from '@/core/permissions/siteAccess'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { STORAGE_KEY } from '@/tools/design/responsive-viewer/storageKey'

import { isFirefoxRuntime } from '@/platform/browser'

import { openSimulatorOverlay } from './overlayService'
import { canOverlaySimulatorOnTab } from './overlayTypes'
import { findOverlayTab, openOrFocusSimulatorPage } from './simulatorPage'

const logger = createLogger('simulator')

async function lastDeviceId(): Promise<string | undefined> {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY)
    const raw = stored[STORAGE_KEY]
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as { lastDevice?: unknown }) : null
    return typeof parsed?.lastDevice === 'string' ? parsed.lastDevice : undefined
  } catch {
    return undefined
  }
}

export async function resolveSimulatorTab(tab?: chrome.tabs.Tab): Promise<chrome.tabs.Tab | undefined> {
  if (tab?.id != null) {
    if (tab.url) return tab
    try {
      return await chrome.tabs.get(tab.id)
    } catch {
      return tab
    }
  }
  try {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    return active ?? tab
  } catch {
    return tab
  }
}

export type SimulatorOpenResult = { opened: 'overlay' | 'tab'; reason?: string }

export async function openSimulatorForTab(
  tab?: chrome.tabs.Tab,
  opts: { url?: string; deviceId?: string; replace?: boolean } = {},
): Promise<SimulatorOpenResult> {
  const target = await resolveSimulatorTab(tab)
  if (opts.url && isRestrictedCaptureUrl(opts.url)) {
    await openOrFocusSimulatorPage({}, target)
    return { opened: 'tab', reason: 'restricted' }
  }
  const pageUrl = target?.url && !isRestrictedCaptureUrl(target.url) ? target.url : undefined
  const url = opts.url && !isRestrictedCaptureUrl(opts.url) ? opts.url : pageUrl
  const device = opts.deviceId ?? (await lastDeviceId())

  const overlayTab = await findOverlayTab(target, url)
  if (overlayTab) {
    const overlay = await tryOpenOverlay(overlayTab, url ?? overlayTab.url, device, opts.replace ?? true)
    if (overlay.ok) {
      if (overlayTab.id != null) await chrome.tabs.update(overlayTab.id, { active: true })
      return { opened: 'overlay' }
    }
    logger.warn('overlay unavailable on this tab', overlay.reason, url)
    await openOrFocusSimulatorPage({ url: url ?? pageUrl, device }, target)
    return { opened: 'tab', reason: overlay.reason }
  }

  logger.warn('overlay unavailable', url ? 'no-matching-tab' : 'restricted', url)
  await openOrFocusSimulatorPage({ url: url ?? pageUrl, device }, target)
  return { opened: 'tab', reason: url ? 'no-matching-tab' : 'restricted' }
}

async function tryOpenOverlay(
  tab: chrome.tabs.Tab | undefined,
  url: string | undefined,
  device?: string,
  replace = true,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (tab?.id == null) return { ok: false, reason: 'no-tab' }
  if (!url) return { ok: false, reason: 'no-url' }
  const pattern = originPatternForUrl(url)
  if (pattern) await requestPermissions({ origins: [pattern] })
  const pageUrl = tab.url && !isRestrictedCaptureUrl(tab.url) ? tab.url : url
  if (!canOverlaySimulatorOnTab(pageUrl, url)) return { ok: false, reason: 'cross-origin' }
  if (isFirefoxRuntime()) return { ok: false, reason: 'firefox' }
  if (await openSimulatorOverlay(tab, { url, deviceId: device, replace })) return { ok: true }
  return { ok: false, reason: 'inject-failed' }
}

async function resolveOverlayTab(tabId?: number, fallback?: chrome.tabs.Tab): Promise<chrome.tabs.Tab | undefined> {
  if (tabId == null) return fallback
  try {
    return await chrome.tabs.get(tabId)
  } catch {
    return fallback
  }
}

export async function handleOpenOverlayMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
): Promise<{ opened: 'overlay' | 'tab'; reason?: string } | null> {
  if (message.type !== 'SIMULATOR_OPEN_OVERLAY') return null
  const tab = await resolveOverlayTab(message.tabId ?? sender.tab?.id, sender.tab)
  return openSimulatorForTab(tab, { url: message.url, deviceId: message.deviceId, replace: true })
}
