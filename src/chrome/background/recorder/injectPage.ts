import { loadRecorderSettings, overlayPrefsFromSettings } from '@/core/recorder/settings'
import type { CropRect, RecorderOverlayPrefs, RecorderSession } from '@/core/recorder/types'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { originPatternForUrl } from '@/core/permissions/siteAccess'

import { endRecordingPageDraw, injectRecordingPageDraw } from '../pageDraw'

export const RECORDER_COUNTDOWN_JS = 'inject/recorder-countdown.js'
export const RECORDER_PILL_JS = 'inject/recorder-pill.js'
export const RECORDER_UNMOUNT_JS = 'inject/recorder-unmount.js'
export const RECORDER_COUNTDOWN_UNMOUNT_JS = 'inject/recorder-countdown-unmount.js'
export const RECORDER_PROBE_JS = 'inject/recorder-probe.js'
export const RECORDER_REGION_JS = 'inject/recorder-region.js'
export const RECORDER_REGION_UNMOUNT_JS = 'inject/recorder-region-unmount.js'
export const RECORDER_REGION_LIVE_JS = 'inject/recorder-region-live.js'
export const RECORDER_PILL_SESSION_KEY = 'tbxRecorderPillSession'
export const RECORDER_TOOLBAR_PREFS_KEY = 'tbxRecorderToolbarPrefs'
export const COUNTDOWN_SEC_KEY = 'tbxCountdownSeconds'
export const COUNTDOWN_CAPTION_KEY = 'tbxCountdownCaption'

export type RecorderTabAccess =
  | { ok: true; tabId: number; url: string }
  | { ok: false; reason: 'no-tab' | 'restricted' | 'permission'; url?: string }

export async function probeRecorderTabAccess(tab: chrome.tabs.Tab): Promise<RecorderTabAccess> {
  if (tab.id == null || !tab.url) return { ok: false, reason: 'no-tab' }
  if (isRestrictedCaptureUrl(tab.url)) return { ok: false, reason: 'restricted' }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [RECORDER_PROBE_JS] })
    return { ok: true, tabId: tab.id, url: tab.url }
  } catch {
    return { ok: false, reason: 'permission', url: tab.url }
  }
}

export function hostPermissionPattern(url: string | undefined): string | null {
  return originPatternForUrl(url)
}

/** Args-only. Chrome serializes this into the tab — do not close over imports. */
export function stampCountdownArgs(seconds: number, caption: string): void {
  const g = globalThis as unknown as { __tbxCountdownSeconds?: number; __tbxCountdownCaption?: string }
  g.__tbxCountdownSeconds = seconds
  g.__tbxCountdownCaption = caption
}

/** Args-only. Content scripts cannot read chrome.storage.session unless access is granted. */
export function stampRecorderPillArgs(session: RecorderSession, prefs: RecorderOverlayPrefs): void {
  const g = globalThis as unknown as {
    __tbxRecorderPillSession?: RecorderSession
    __tbxRecorderToolbarPrefs?: RecorderOverlayPrefs
  }
  g.__tbxRecorderPillSession = session
  g.__tbxRecorderToolbarPrefs = prefs
}

/** Args-only. Live region overlay reads this before chrome.storage.session. */
export function stampRecorderRegionCrop(crop: CropRect | null): void {
  const g = globalThis as unknown as { __tbxRecorderRegionCrop?: CropRect | null }
  g.__tbxRecorderRegionCrop = crop
}

/** Args-only. Runs in the tab so canvas crop can map CSS pixels onto the capture. */
export function readTabViewport(): {
  viewportWidth: number
  viewportHeight: number
  devicePixelRatio: number
} {
  return {
    viewportWidth: Math.max(1, window.innerWidth),
    viewportHeight: Math.max(1, window.innerHeight),
    devicePixelRatio: window.devicePixelRatio || 1,
  }
}

export async function measureTabViewport(
  tabId: number,
): Promise<{ viewportWidth: number; viewportHeight: number; devicePixelRatio: number } | null> {
  try {
    const [injected] = await chrome.scripting.executeScript({
      target: { tabId },
      func: readTabViewport,
    })
    const view = injected?.result
    if (!view?.viewportWidth || !view?.viewportHeight) return null
    return view
  } catch {
    return null
  }
}

export async function injectRecorderCountdown(tabId: number, seconds: number, caption: string): Promise<void> {
  await chrome.storage.session.set({
    [COUNTDOWN_SEC_KEY]: seconds,
    [COUNTDOWN_CAPTION_KEY]: caption,
  })
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: stampCountdownArgs,
      args: [seconds, caption],
    })
  } catch {
    /* files still mount; storage callback applies remaining seconds */
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_COUNTDOWN_JS],
  })
}

export async function injectRecorderPill(tabId: number, session: RecorderSession): Promise<void> {
  if (session.crop?.exact) return
  const settings = await loadRecorderSettings()
  if (!settings.floatingToolbar) return
  const prefs: RecorderOverlayPrefs = overlayPrefsFromSettings(settings, session.source)
  await chrome.storage.session.set({
    [RECORDER_PILL_SESSION_KEY]: session,
    [RECORDER_TOOLBAR_PREFS_KEY]: prefs,
  })
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: stampRecorderPillArgs,
      args: [session, prefs],
    })
  } catch {
    /* files still mount from the isolated-world stamp when this injection is allowed */
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_PILL_JS],
  })
  await injectRecordingPageDraw(tabId).catch(() => undefined)
}

export async function injectRecorderRegionLive(tabId: number, crop: CropRect): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: stampRecorderRegionCrop,
      args: [crop],
    })
  } catch {
    /* files still mount when this injection is allowed */
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_REGION_LIVE_JS],
  })
}

export async function injectRecorderRegion(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_REGION_JS],
  })
}

export async function unmountRecorderRegion(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_REGION_UNMOUNT_JS],
  })
}

export async function unmountRecorderCountdown(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [RECORDER_COUNTDOWN_UNMOUNT_JS],
  })
}

export async function unmountCountdownOnAllTabs(): Promise<void> {
  const tabs = await chrome.tabs.query({})
  await Promise.all(
    tabs.map((tab) =>
      tab.id != null ? unmountRecorderCountdown(tab.id).catch(() => undefined) : undefined,
    ),
  )
}

export async function unmountRecorderPageUi(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({ target: { tabId }, files: [RECORDER_UNMOUNT_JS] })
  await endRecordingPageDraw(tabId).catch(() => undefined)
}

export async function clearRecorderPageOverlays(tabId: number): Promise<void> {
  await unmountRecorderPageUi(tabId).catch(() => undefined)
}
