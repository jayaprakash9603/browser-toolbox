import { createLogger } from '@/core/logging'

type ToolStateSync = (tab: chrome.tabs.Tab) => void | Promise<void>

const logger = createLogger('tool-state-sync')
const syncers = new Set<ToolStateSync>()

export function registerToolStateSync(syncer: ToolStateSync): () => void {
  syncers.add(syncer)
  return () => syncers.delete(syncer)
}

export async function syncToolStateForTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  if (!tab) return
  await Promise.all(
    [...syncers].map(async (syncer) => {
      try {
        await syncer(tab)
      } catch (error) {
        logger.debug('tool state sync failed', error)
      }
    }),
  )
}

export async function syncToolStateForActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  if (tab?.id != null) await syncToolStateForTab(tab.id)
}
