import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { createLogger } from '@/core/logging'
import { resolveContextMenuVisibility } from '@/core/settings/contextMenuVisibility'
import { getSettings } from '@/features/settings/settingsService'

import { registerContextMenuOnShown } from './contextMenuShown'
import { buildImageConvertMenus } from './imageConvert'
import { buildPipMenus } from './pip'
import { buildLinkPreviewMenus, linkPreviewMenuAllowed } from './linkPreview/menus'
import { loadLinkPreviewSettings } from '@/core/link-preview/settings'
import { buildChatPulseMenus } from './sites/whatsappAnalytics'
import { buildRecorderMenus } from './recorder/contextMenus'
import { buildScreenshotMenus } from './screenshot/contextMenus'
import { buildClipboardPanelMenus } from './clipboardPanel/menus'
import { buildColorPickerMenus } from './colorPicker/menus'
import { buildPageDrawMenus } from './pageDraw/menus'
import { loadWebNoteSettings } from '@/core/webNotes'
import { buildWebNotesMenus, refreshWebNotesToggleMenu, webNotesMenuAllowed } from './webNotes/menus'
import { buildSiteQuickActionMenus } from './siteQuickActions'
import { buildTaskMenus } from './tasks'
import { buildReadingListMenus } from './readingList'
import { buildBookmarkMenus } from './bookmarks'
import { buildJobAssistantMenus } from './jobAssistant/menus'
import { buildSimulatorMenus } from './responsiveViewer/menuItem'
import { buildAtsKeywordMenus } from './atsKeywords'

const logger = createLogger('context-menus')

let rebuildQueue: Promise<void> = Promise.resolve()
let rebuildRequested = false
let rebuildInFlight = false
let onShownRegistered = false

function ensureContextMenuOnShown(): void {
  if (onShownRegistered) return
  onShownRegistered = true
  registerContextMenuOnShown()
}

function createContextMenu(properties: chrome.contextMenus.CreateProperties): void {
  chrome.contextMenus.create(properties, () => {
    const err = chrome.runtime.lastError
    if (err && !/duplicate id/i.test(err.message ?? '')) {
      logger.warn('contextMenus.create failed', properties.id, err.message)
    }
  })
}

async function rebuildContextMenusOnce(): Promise<void> {
  const settings = await getSettings()
  const menu = resolveContextMenuVisibility(settings)

  await chrome.contextMenus.removeAll()
  if (menu.openPanel) {
    createContextMenu({
      id: 'toolbox.open',
      title: getChromeMessage('contextMenuOpen'),
      contexts: ['all'],
    })
  }
  if (menu.mobileSimulator) buildSimulatorMenus(createContextMenu)
  if (menu.draw) buildPageDrawMenus(createContextMenu)
  const webNotesMenu = menu.webNotes && webNotesMenuAllowed(await loadWebNoteSettings())
  if (webNotesMenu) buildWebNotesMenus(createContextMenu)
  if (menu.siteQuickActions) buildSiteQuickActionMenus(createContextMenu)
  if (menu.colorPicker) buildColorPickerMenus(createContextMenu)
  if (menu.clipboardHistory && settings.clipboardHistoryEnabled) {
    buildClipboardPanelMenus(createContextMenu)
  }
  if (linkPreviewMenuAllowed(await loadLinkPreviewSettings())) buildLinkPreviewMenus(createContextMenu)
  const builders: { name: string; run: () => void | Promise<void>; enabled: boolean }[] = [
    { name: 'imageConvert', run: buildImageConvertMenus, enabled: menu.saveImageAs },
    { name: 'pip', run: buildPipMenus, enabled: menu.pictureInPicture },
    { name: 'chatPulse', run: buildChatPulseMenus, enabled: menu.chatPulse },
  ]
  if (menu.screenshot) {
    try {
      buildScreenshotMenus(createContextMenu)
    } catch (error) {
      logger.warn('screenshot menu build failed', error)
    }
  }
  if (menu.screenRecorder) {
    try {
      buildRecorderMenus(createContextMenu)
    } catch (error) {
      logger.warn('recorder menu build failed', error)
    }
  }
  if (menu.tasks) {
    try {
      buildTaskMenus(createContextMenu)
    } catch (error) {
      logger.warn('tasks menu build failed', error)
    }
  }
  if (menu.readingList) {
    try {
      buildReadingListMenus(createContextMenu)
    } catch (error) {
      logger.warn('reading list menu build failed', error)
    }
  }
  if (menu.bookmarks) {
    try {
      buildBookmarkMenus(createContextMenu)
    } catch (error) {
      logger.warn('bookmark menu build failed', error)
    }
  }
  try {
    buildJobAssistantMenus(createContextMenu)
  } catch (error) {
    logger.warn('job assistant menu build failed', error)
  }
  if (menu.atsKeywords) {
    try {
      buildAtsKeywordMenus(createContextMenu)
    } catch (error) {
      logger.warn('ats keyword menu build failed', error)
    }
  }
  for (const { name, run, enabled } of builders) {
    if (!enabled) continue
    try {
      await run()
    } catch (error) {
      logger.warn(`${name} menu build failed`, error)
    }
  }
  if (webNotesMenu) await refreshWebNotesToggleMenu()
}

/** Serializes rebuilds and coalesces bursts from storage/install/startup listeners. */
export function enqueueContextMenuRebuild(): Promise<void> {
  ensureContextMenuOnShown()
  rebuildRequested = true
  if (!rebuildInFlight) {
    rebuildInFlight = true
    rebuildQueue = rebuildQueue
      .then(async () => {
        do {
          rebuildRequested = false
          try {
            await rebuildContextMenusOnce()
          } catch (error) {
            logger.warn('context menu rebuild failed', error)
          }
        } while (rebuildRequested)
      })
      .finally(() => {
        rebuildInFlight = false
      })
  }
  return rebuildQueue
}
