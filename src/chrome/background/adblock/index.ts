import { getAdblockState, isBlockingActiveForUrl, type AdblockState } from '@/core/adblock'
import { STORAGE_KEYS } from '@/core/constants'
import { registerMessageHandler } from '@/core/messaging'
import { createLogger } from '@/core/logging'
import { getAdblockRuntimeProfile, shouldReconcileNetworkOnTabComplete } from '@/platform/adblock/runtime'

import { syncAllowlistRules } from './allowlist'
import { injectIntoOpenTabs, injectYoutubeOpenTabs, syncContentScripts } from './contentScripts'
import { registerFilterListAlarms, refreshFilterLists } from './filterListSync'
import { configureMobileAdblockPopup } from './mobilePopup'
import { syncMobileNetworkFallback } from './mobileNetwork'
import { syncStaticRulesets } from './rulesets'
import {
  configureBadge,
  getTabEntry,
  reconcileNetworkCount,
  recordTabDelta,
  removeTab,
  resetTab,
  resetTotals,
  startNetworkCounter,
  updateTabMeta,
} from './stats'

const logger = createLogger('adblock')

let syncQueue: Promise<void> = Promise.resolve()
let liveCounting = false
let runtimeProfile = getAdblockRuntimeProfile()
let cachedState: AdblockState | null = null

export function syncAdblockState(): Promise<void> {
  syncQueue = syncQueue
    .then(async () => {
      runtimeProfile = getAdblockRuntimeProfile()
      const state = await getAdblockState()
      cachedState = state
      await syncStaticRulesets(state)
      await syncAllowlistRules(state.allowlist)
      await syncContentScripts(state)
      await configureBadge(state.enabled)
      await injectIntoOpenTabs(state)
      await injectYoutubeOpenTabs(state)
      await syncMobileNetworkFallback(state)
      logger.debug('synced', { enabled: state.enabled })
    })
    .catch((error) => logger.warn('sync failed', error))
  return syncQueue
}

async function resolveTabId(tabId?: number): Promise<number> {
  if (tabId != null) return tabId
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (active?.id == null) throw new Error('No active tab')
  return active.id
}

function registerTabTracking(): void {
  chrome.tabs.onUpdated?.addListener((tabId, info, tab) => {
    const state = cachedState
    const url = info.url ?? tab.url
    if (!state || !isBlockingActiveForUrl(state, url)) return
    if (info.status === 'loading' && info.url) {
      void resetTab(tabId, info.url, tab.title ?? '', tab.favIconUrl)
      return
    }
    if (info.title || info.favIconUrl || info.url) void updateTabMeta(tabId, tab)
    if (info.status === 'complete' && !liveCounting && shouldReconcileNetworkOnTabComplete(runtimeProfile)) {
      void reconcileNetworkCount(tabId)
    }
  })
  chrome.tabs.onRemoved?.addListener((tabId) => void removeTab(tabId))
}

export function registerAdblock(): void {
  runtimeProfile = getAdblockRuntimeProfile()
  void configureMobileAdblockPopup(runtimeProfile)

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEYS.adblock]) {
      cachedState = null
      void syncAdblockState()
    }
  })

  liveCounting = startNetworkCounter()
  registerTabTracking()
  registerFilterListAlarms()

  registerMessageHandler('ADBLOCK_COSMETIC_REPORT', async (message, sender) => {
    if (message.type !== 'ADBLOCK_COSMETIC_REPORT' || sender.tab?.id == null) return null
    await recordTabDelta(sender.tab.id, { hidden: message.hidden, youtube: message.youtube })
    return null
  })

  registerMessageHandler('ADBLOCK_GET_TAB_STATS', async (message) => {
    const requested = message.type === 'ADBLOCK_GET_TAB_STATS' ? message.tabId : undefined
    const tabId = await resolveTabId(requested)
    if (!liveCounting) await reconcileNetworkCount(tabId)
    const [entry, state, tab] = await Promise.all([
      getTabEntry(tabId),
      getAdblockState(),
      chrome.tabs.get(tabId).catch(() => null),
    ])
    const url = tab?.url ?? entry.url
    return { ...entry, url, active: isBlockingActiveForUrl(state, url) }
  })

  registerMessageHandler('ADBLOCK_RELOAD_TAB', async (message) => {
    const requested = message.type === 'ADBLOCK_RELOAD_TAB' ? message.tabId : undefined
    const tabId = await resolveTabId(requested)
    await chrome.tabs.reload(tabId)
    return { reloaded: true }
  })

  registerMessageHandler('ADBLOCK_RESET_TOTALS', async () => {
    await resetTotals()
    return { reset: true }
  })

  registerMessageHandler('ADBLOCK_REFRESH_LISTS', async () => {
    const state = await refreshFilterLists(true)
    return {
      refreshed: true,
      subscriptionSync: state.subscriptionSync,
    }
  })

  void syncAdblockState()
}
