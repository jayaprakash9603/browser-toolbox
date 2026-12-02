import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { loadWebNoteSettings } from '@/core/webNotes'
import type { WebNoteSettings } from '@/core/webNotes/types'

export const WEB_NOTES_MENU_PARENT = 'toolbox.webNotes'
export const WEB_NOTES_MENU_COMMENT = 'toolbox.webNotes.comment'
export const WEB_NOTES_MENU_NOTE = 'toolbox.webNotes.note'
export const WEB_NOTES_MENU_VIEW = 'toolbox.webNotes.view'
export const WEB_NOTES_MENU_TOGGLE = 'toolbox.webNotes.toggle'

const WEB_NOTES_CONTEXTS: NonNullable<chrome.contextMenus.CreateProperties['contexts']> = [
  'page',
  'frame',
  'selection',
  'editable',
  'link',
  'image',
]

/** The right-click entry follows only `enabled` + `contextMenuEnabled`, never the floating icon or toolbar. */
export function webNotesMenuAllowed(settings: Pick<WebNoteSettings, 'enabled' | 'contextMenuEnabled'>): boolean {
  return settings.enabled && settings.contextMenuEnabled
}

export function webNotesMenuKey(settings: Pick<WebNoteSettings, 'enabled' | 'contextMenuEnabled'>): string {
  return webNotesMenuAllowed(settings) ? 'on' : 'off'
}

export function webNotesToggleTitle(visible: boolean): string {
  return getChromeMessage(visible ? 'contextMenuWebNotesToggleOff' : 'contextMenuWebNotesToggleOn')
}

export async function refreshWebNotesToggleMenu(visible?: boolean): Promise<void> {
  if (!chrome.contextMenus?.update) return
  try {
    const on = visible ?? (await loadWebNoteSettings()).inPageCommentsVisible
    chrome.contextMenus.update(WEB_NOTES_MENU_TOGGLE, { title: webNotesToggleTitle(on) }, () => {
      void chrome.runtime.lastError
    })
  } catch {
    /* menu may be absent while context menus rebuild */
  }
}

export function buildWebNotesMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
  commentsVisible = false,
): void {
  create({
    id: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotes'),
    contexts: WEB_NOTES_CONTEXTS,
  })
  create({
    id: WEB_NOTES_MENU_COMMENT,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesComment'),
    contexts: WEB_NOTES_CONTEXTS,
  })
  create({
    id: WEB_NOTES_MENU_NOTE,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesNote'),
    contexts: WEB_NOTES_CONTEXTS,
  })
  create({
    id: WEB_NOTES_MENU_VIEW,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesView'),
    contexts: WEB_NOTES_CONTEXTS,
  })
  create({
    id: WEB_NOTES_MENU_TOGGLE,
    parentId: WEB_NOTES_MENU_PARENT,
    title: webNotesToggleTitle(commentsVisible),
    contexts: WEB_NOTES_CONTEXTS,
  })
}

export function isWebNotesMenuItem(menuItemId: string): boolean {
  return menuItemId === WEB_NOTES_MENU_PARENT || menuItemId.startsWith('toolbox.webNotes.')
}

export function intentFromMenuItem(menuItemId: string): 'add-comment' | 'add-note' | 'view' | 'toggle' {
  if (menuItemId === WEB_NOTES_MENU_NOTE) return 'add-note'
  if (menuItemId === WEB_NOTES_MENU_VIEW || menuItemId === WEB_NOTES_MENU_PARENT) return 'view'
  if (menuItemId === WEB_NOTES_MENU_TOGGLE) return 'toggle'
  return 'add-comment'
}
