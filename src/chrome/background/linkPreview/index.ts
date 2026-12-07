import { STORAGE_KEYS } from '@/core/constants'
import { registerMessageHandler } from '@/core/messaging'
import { loadLinkPreviewSettings, normalizeLinkPreviewSettings } from '@/core/link-preview/settings'

import { enqueueContextMenuRebuild } from '../contextMenus'

import { setLinkPreviewFramingAllowed } from './framing'
import { fetchLinkPage } from './pageFetch'

export { buildLinkPreviewMenus, isLinkPreviewMenuItem, linkPreviewMenuAllowed } from './menus'

/**
 * Forwards "Preview This Link" to the top frame of the clicked tab. The content script decides
 * whether the feature is still enabled, so a stale menu never opens anything on its own.
 */
export async function handleLinkPreviewMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  if (tab?.id == null || !info.linkUrl) return
  await chrome.tabs
    .sendMessage(tab.id, { type: 'LINK_PREVIEW_OPEN', url: info.linkUrl }, { frameId: 0 })
    .catch(() => undefined)
}

/** Settings edits rebuild the context menu so the item appears or disappears immediately. */
export function registerLinkPreview(): void {
  const parentOrigin = new URL(chrome.runtime.getURL('')).origin

  void loadLinkPreviewSettings()
    .then((settings) => setLinkPreviewFramingAllowed(settings.enabled))
    .catch(() => undefined)

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(STORAGE_KEYS.linkPreview in changes)) return
    void enqueueContextMenuRebuild()
    void setLinkPreviewFramingAllowed(
      normalizeLinkPreviewSettings(changes[STORAGE_KEYS.linkPreview].newValue).enabled,
    )
  })

  // Only extension pages may toggle the preview framing rule.
  registerMessageHandler('LINK_PREVIEW_FRAMING_SET', (message, sender) => {
    if (message.type !== 'LINK_PREVIEW_FRAMING_SET') return { applied: false }
    if (!sender.url?.startsWith(parentOrigin)) return { applied: false }
    if (!message.allowed) return setLinkPreviewFramingAllowed(false)
    return loadLinkPreviewSettings().then((settings) =>
      setLinkPreviewFramingAllowed(settings.enabled),
    )
  })

  // Only the extension's own pages may ask for a page's headers and HTML; websites cannot.
  registerMessageHandler('LINK_PREVIEW_FETCH_PAGE', (message, sender) => {
    if (message.type !== 'LINK_PREVIEW_FETCH_PAGE') return { ok: false, reason: 'invalid' }
    if (!sender.url?.startsWith(parentOrigin)) return { ok: false, reason: 'invalid' }
    return fetchLinkPage(message.url, parentOrigin)
  })
}
