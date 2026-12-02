import { getChromeMessage } from '@/core/i18n/chromeMessages'

export const WEB_NOTES_MENU_PARENT = 'toolbox.webNotes'
export const WEB_NOTES_MENU_COMMENT = 'toolbox.webNotes.comment'
export const WEB_NOTES_MENU_NOTE = 'toolbox.webNotes.note'
export const WEB_NOTES_MENU_VIEW = 'toolbox.webNotes.view'
export const WEB_NOTES_MENU_TOGGLE = 'toolbox.webNotes.toggle'

export function buildWebNotesMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  create({
    id: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotes'),
    contexts: ['page', 'frame', 'selection', 'editable'],
  })
  create({
    id: WEB_NOTES_MENU_COMMENT,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesComment'),
    contexts: ['page', 'frame', 'selection', 'editable'],
  })
  create({
    id: WEB_NOTES_MENU_NOTE,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesNote'),
    contexts: ['page', 'frame', 'selection', 'editable'],
  })
  create({
    id: WEB_NOTES_MENU_VIEW,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesView'),
    contexts: ['page', 'frame', 'selection', 'editable'],
  })
  create({
    id: WEB_NOTES_MENU_TOGGLE,
    parentId: WEB_NOTES_MENU_PARENT,
    title: getChromeMessage('contextMenuWebNotesToggle'),
    contexts: ['page', 'frame', 'selection', 'editable'],
  })
}

export function isWebNotesMenuItem(menuItemId: string): boolean {
  return menuItemId === WEB_NOTES_MENU_PARENT || menuItemId.startsWith('toolbox.webNotes.')
}

export function intentFromMenuItem(menuItemId: string): 'add-comment' | 'add-note' | 'view' | 'toggle' {
  if (menuItemId === WEB_NOTES_MENU_NOTE) return 'add-note'
  if (menuItemId === WEB_NOTES_MENU_VIEW) return 'view'
  if (menuItemId === WEB_NOTES_MENU_TOGGLE) return 'toggle'
  return 'add-comment'
}
