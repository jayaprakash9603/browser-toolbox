import type { RecorderSession } from '@/core/recorder/types'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'

import { createLogger } from '@/core/logging'

import { injectRecorderPill, injectRecorderRegionLive, unmountRecorderPageUi } from './injectPage'

const logger = createLogger('recorder-pill')

let roamingPillTabId: number | undefined

export function roamingPillHostTabId(): number | undefined {
  return roamingPillTabId
}

export function usesRoamingPill(session: RecorderSession): boolean {
  return session.phase !== 'stopping'
}

async function tabCanHostPill(tabId: number): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(tabId)
    return tab.id != null && !!tab.url && !isRestrictedCaptureUrl(tab.url)
  } catch {
    return false
  }
}

async function injectRegionLive(session: RecorderSession): Promise<void> {
  if (!session.crop || session.tabId == null) return
  await injectRecorderRegionLive(session.tabId, session.crop).catch((error) =>
    logger.warn('region overlay failed', error),
  )
}

async function unmountPillOnTab(tabId: number, session?: RecorderSession): Promise<void> {
  await unmountRecorderPageUi(tabId).catch(() => undefined)
  if (session?.crop && session.tabId === tabId) await injectRegionLive(session)
}

export async function clearRoamingPill(): Promise<void> {
  if (roamingPillTabId == null) return
  const tabId = roamingPillTabId
  roamingPillTabId = undefined
  await unmountPillOnTab(tabId)
}

export async function syncRoamingPill(session: RecorderSession, tabId: number): Promise<void> {
  if (!usesRoamingPill(session) || session.pageTabId === tabId) return
  if (!(await tabCanHostPill(tabId))) return
  if (roamingPillTabId != null && roamingPillTabId !== tabId) {
    void unmountPillOnTab(roamingPillTabId, session)
  }
  roamingPillTabId = tabId
  await injectRecorderPill(tabId, session).catch((error) => logger.warn('toolbar inject failed', error))
  await injectRegionLive(session)
}

export async function syncRoamingPillToFocused(session: RecorderSession): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  if (tab?.id != null) await syncRoamingPill(session, tab.id)
}

export async function syncRecorderPill(session: RecorderSession): Promise<void> {
  if (session.host === 'offscreen' && session.tabId != null) {
    await injectRecorderPill(session.tabId, session).catch((error) => logger.warn('toolbar inject failed', error))
    await injectRegionLive(session)
    return
  }
  if (usesRoamingPill(session)) {
    const host = roamingPillTabId
    if (host != null && (await tabCanHostPill(host))) {
      await injectRecorderPill(host, session).catch((error) => logger.warn('toolbar inject failed', error))
      await injectRegionLive(session)
      return
    }
    if (session.returnTabId != null) await syncRoamingPill(session, session.returnTabId)
    else await syncRoamingPillToFocused(session)
  }
}

export async function clearRecorderPillForSession(session: RecorderSession): Promise<void> {
  if (session.host === 'offscreen' && session.tabId != null) {
    await unmountPillOnTab(session.tabId)
  }
  await clearRoamingPill()
}
