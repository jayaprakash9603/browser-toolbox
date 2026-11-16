import { getChromeMessage } from '@/core/i18n/chromeMessages'

export const PAGE_DRAW_MENU_ID = 'toolbox.draw'

export function buildPageDrawMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  create({
    id: PAGE_DRAW_MENU_ID,
    title: getChromeMessage('contextMenuDraw'),
    contexts: ['page', 'frame', 'selection', 'image', 'link'],
  })
}

export function isPageDrawMenuItem(menuItemId: string): boolean {
  return menuItemId === PAGE_DRAW_MENU_ID
}
