import { getToolboxCommand } from '@/core/commands'
import { createLogger } from '@/core/logging'
import { stashPayload } from '@/core/payloads'
import { requestOpenCommandPalette } from '@/core/panel/navigationSession'
import { loadWebNoteSettings } from '@/core/webNotes'
import { contentScriptBundlePath, ensureContentScriptInTab, getActiveBrowserTab } from '@/chrome/contentScriptClient'

import { togglePipInTab } from './pip'
import { addPageAsTask } from './tasks'
import { pickColorOnPage } from './colorPicker'
import { runFormCommand } from './formMemory'
import { openScreenshotCaptureMenu } from './screenshot/menu'
import { modeFromCommand, startScreenshot } from './screenshot/start'
import { openExtensionPanel } from '@/platform/panel'
import { openSimulatorForTab } from './responsiveViewer/openSimulator'
import { toggleRecorderFromCommand } from './recorder'
import { runWebNotesIntent } from './webNotes'

const logger = createLogger('commands')

async function injectContentScript(tabId: number): Promise<boolean> {
  if (!contentScriptBundlePath()) return false
  try {
    await ensureContentScriptInTab(tabId)
    return true
  } catch (error) {
    logger.warn('content script injection failed', error)
    return false
  }
}

function startSidePanelOpen(windowId: number | undefined): Promise<void> | undefined {
  if (windowId == null) return undefined
  return openExtensionPanel({ windowId }).then(() => undefined)
}

export async function executeToolboxCommand(command: string, tab?: chrome.tabs.Tab): Promise<void> {
  if (command === 'toggle-pip') {
    await togglePipInTab(tab)
    return
  }
  if (command === 'toggle-recording') {
    await toggleRecorderFromCommand(tab)
    return
  }
  if (command === 'add-page-task') {
    await addPageAsTask(tab)
    return
  }

  if (command === 'pick-color') {
    await pickColorOnPage(tab)
    return
  }

  if (command === 'form-fill' || command === 'form-clear') {
    await runFormCommand(command, tab)
    return
  }

  if (command === 'open-mobile-simulator') {
    await openSimulatorForTab(tab)
    return
  }

  if (command === 'web-notes-add-comment' || command === 'web-notes-add-note' || command === 'web-notes-toggle') {
    const settings = await loadWebNoteSettings()
    if (!settings.keyboardShortcutsEnabled) return
    const intent =
      command === 'web-notes-add-comment' ? 'add-comment' : command === 'web-notes-add-note' ? 'add-note' : 'toggle'
    await runWebNotesIntent(intent, tab)
    return
  }

  const def = getToolboxCommand(command)
  const opensPanel = def?.opensPanel ?? command !== 'toggle-pip'

  const paletteIntent =
    command === 'open-command-palette' ? requestOpenCommandPalette() : undefined
  const openStarted = opensPanel ? startSidePanelOpen(tab?.windowId) : undefined

  let resolvedTab = tab
  if (opensPanel && tab?.windowId == null) {
    resolvedTab = (await getActiveBrowserTab()) ?? tab
    if (resolvedTab?.windowId != null && openStarted === undefined) {
      await startSidePanelOpen(resolvedTab.windowId)
    }
  }

  if (openStarted) await openStarted
  if (paletteIntent) await paletteIntent

  switch (command) {
    case 'open-command-palette':
      break
    case 'pick-element': {
      const pickTab = resolvedTab ?? tab
      if (pickTab?.id != null) {
        const injected = await injectContentScript(pickTab.id)
        if (injected) {
          await stashPayload({ toolId: 'qa.element-inspector', pageUrl: pickTab.url })
          try {
            await chrome.tabs.sendMessage(pickTab.id, { type: 'PICK_ELEMENT_START' })
          } catch (error) {
            logger.warn('picker start failed', error)
          }
        }
      }
      break
    }
    case 'capture-screenshot':
    case 'capture-entire':
    case 'capture-visible':
    case 'capture-selection':
    case 'capture-element': {
      const mode = modeFromCommand(command)
      if (mode) await startScreenshot(mode, resolvedTab ?? tab)
      break
    }
    case 'capture-menu': {
      const menuTab = resolvedTab ?? tab
      if (menuTab?.id != null) {
        await chrome.scripting.executeScript({
          target: { tabId: menuTab.id },
          func: openScreenshotCaptureMenu,
        })
      }
      break
    }
    default:
      logger.debug('unknown command', command)
  }
}
