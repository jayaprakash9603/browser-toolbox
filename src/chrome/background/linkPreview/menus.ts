import { LINK_PREVIEW_MENU_ID } from '@/core/link-preview/constants'
import type { LinkPreviewSettings } from '@/core/link-preview/types'

export function linkPreviewMenuAllowed(
  settings: Pick<LinkPreviewSettings, 'enabled' | 'contextMenuEnabled'>,
): boolean {
  return settings.enabled && settings.contextMenuEnabled
}

/** "Preview This Link" as a top-level item in the menu that appears on links. */
export function buildLinkPreviewMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  create({ id: LINK_PREVIEW_MENU_ID, title: 'Preview This Link', contexts: ['link'] })
}

export function isLinkPreviewMenuItem(menuItemId: string): boolean {
  return menuItemId === LINK_PREVIEW_MENU_ID
}
