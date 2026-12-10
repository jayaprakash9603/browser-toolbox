import { getActiveWebTab } from '@/chrome/contentScriptClient'
import { pageDrawKeyFromUrl, pageDrawOverlayUrl } from '@/core/draw/page'
import { readPageDrawSeeThrough } from '@/core/draw/pageDrawSettings'
import {
  clearPageDrawTab,
  readPageDrawTab,
  writePageDrawTab,
} from '@/core/draw/pageDrawState'
import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { createLogger } from '@/core/logging'
import { registerMessageHandler } from '@/core/messaging'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'

import { PAGE_DRAW_JS } from './injectPaths'
import { syncToolStateForTab } from '../toolStateSync'

const logger = createLogger('page-draw')
const HOST_ID = 'one-panel-page-draw-host'

function overlayText() {
  return {
    resume: getChromeMessage('pageDrawResume'),
    close: getChromeMessage('pageDrawClose'),
    drawing: getChromeMessage('contextMenuDraw'),
  }
}

async function resolveDrawTab(tab?: chrome.tabs.Tab): Promise<chrome.tabs.Tab | undefined> {
  if (tab?.id != null && !isRestrictedCaptureUrl(tab.url)) return tab
  const active = await getActiveWebTab()
  if (active?.id != null && !isRestrictedCaptureUrl(active.url)) return active
  return undefined
}

async function overlayPresent(tabId: number): Promise<boolean> {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (hostId: string) => Boolean(document.getElementById(hostId)),
      args: [HOST_ID],
    })
    return Boolean(result?.result)
  } catch {
    return false
  }
}

async function injectPageDraw(
  tabId: number,
  payload: {
    enabled: boolean
    src?: string
    seeThrough?: boolean
    recording?: boolean
    ownedByRecording?: boolean
    recordingEnd?: boolean
  },
): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (data: Record<string, unknown>) => {
      ;(window as Window & { __TBX_PAGE_DRAW__?: Record<string, unknown> }).__TBX_PAGE_DRAW__ = data
    },
    args: [{ ...payload, text: overlayText() }],
  })
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [PAGE_DRAW_JS],
  })
}

export async function injectRecordingPageDraw(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId)
    if (tab.id == null || isRestrictedCaptureUrl(tab.url)) return
    const present = await overlayPresent(tabId)
    const pageKey = pageDrawKeyFromUrl(tab.url ?? '')
    await injectPageDraw(tabId, {
      enabled: true,
      src: pageDrawOverlayUrl(pageKey, tab.title, { recording: true, seeThrough: true }),
      seeThrough: true,
      recording: true,
      ownedByRecording: !present,
    })
    await writePageDrawTab(tabId, true)
  } catch (error) {
    logger.warn('recording draw inject failed', error)
  }
}

export async function endRecordingPageDraw(tabId: number): Promise<void> {
  try {
    await injectPageDraw(tabId, { enabled: false, recordingEnd: true })
  } catch {
    /* tab gone */
  }
}

export async function setPageDrawOnTab(
  tab: chrome.tabs.Tab | undefined,
  enabled: boolean,
): Promise<{ enabled: boolean; tabId: number | null; error?: string }> {
  const target = await resolveDrawTab(tab)
  if (target?.id == null) {
    return { enabled: false, tabId: null, error: 'unavailable' }
  }
  try {
    if (enabled) {
      const pageKey = pageDrawKeyFromUrl(target.url ?? '')
      const seeThrough = await readPageDrawSeeThrough()
      await injectPageDraw(target.id, {
        enabled: true,
        src: pageDrawOverlayUrl(pageKey, target.title, { seeThrough }),
        seeThrough,
      })
    } else {
      await injectPageDraw(target.id, { enabled: false })
    }
    await writePageDrawTab(target.id, enabled)
    return { enabled, tabId: target.id }
  } catch (error) {
    logger.warn('page draw inject failed', error)
    await writePageDrawTab(target.id, false)
    return { enabled: false, tabId: target.id, error: 'unavailable' }
  }
}

export async function togglePageDrawOnTab(
  tab?: chrome.tabs.Tab,
): Promise<{ enabled: boolean; tabId: number | null; error?: string }> {
  const target = await resolveDrawTab(tab)
  if (target?.id == null) {
    return { enabled: false, tabId: null, error: 'unavailable' }
  }
  const present = await overlayPresent(target.id)
  return setPageDrawOnTab(target, !present)
}

export async function resolvePageDrawForTab(
  tab?: chrome.tabs.Tab,
): Promise<{ enabled: boolean; tabId: number | null }> {
  const target = await resolveDrawTab(tab)
  if (target?.id == null) return { enabled: false, tabId: null }
  const present = await overlayPresent(target.id)
  if (present) {
    await writePageDrawTab(target.id, true)
    return { enabled: true, tabId: target.id }
  }
  const stored = await readPageDrawTab(target.id)
  if (stored) await writePageDrawTab(target.id, false)
  return { enabled: false, tabId: target.id }
}

export function registerPageDraw(): void {
  registerMessageHandler('PAGE_DRAW_PANEL_GET', async (_message, sender) => {
    return resolvePageDrawForTab(sender.tab)
  })

  registerMessageHandler('PAGE_DRAW_PANEL_SET', async (message, sender) => {
    if (message.type !== 'PAGE_DRAW_PANEL_SET') return
    const result = await setPageDrawOnTab(sender.tab, message.enabled)
    if (result.tabId != null) await syncToolStateForTab(result.tabId)
    return result
  })

  registerMessageHandler('PAGE_DRAW_TAB_STATE', async (message, sender) => {
    if (message.type !== 'PAGE_DRAW_TAB_STATE' || sender.tab?.id == null) return
    await writePageDrawTab(sender.tab.id, message.enabled)
    return { synced: true }
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    void clearPageDrawTab(tabId)
  })
}
