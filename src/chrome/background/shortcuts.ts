import {
  DEFAULT_KEYBOARD_SHORTCUTS_STATE,
  findCommandForKeyEvent,
  getEffectiveBinding,
  getKeyboardShortcutsState,
  GLOBAL_TOOLBOX_COMMANDS,
  getToolboxCommand,
} from '@/core/commands'
import { parseChromeShortcut } from '@/core/commands/accelerator'
import { MANIFEST_COMMAND_IDS } from '@/core/commands/manifest'
import { loadWebNoteSettings } from '@/core/webNotes'
import { registerMessageHandler } from '@/core/messaging'
import { createLogger } from '@/core/logging'
import { requestOpenCommandPalette } from '@/core/panel/navigationSession'
import { openExtensionPanel } from '@/platform/panel'

import { getActiveWebTab } from '@/chrome/contentScriptClient'

import { executeToolboxCommand } from './executeCommand'
import { syncShortcutContentScripts } from './shortcutContentScripts'
import { syncManifestShortcuts } from './syncManifestShortcuts'

const logger = createLogger('shortcuts')

let shortcutState: import('@/core/commands').KeyboardShortcutsState = {
  ...DEFAULT_KEYBOARD_SHORTCUTS_STATE,
}

async function refreshShortcutState(): Promise<void> {
  shortcutState = await getKeyboardShortcutsState()
}

const FORM_COMMANDS = new Set(['form-fill', 'form-clear'])
const WEB_NOTES_COMMANDS = new Set(['web-notes-add-comment', 'web-notes-add-note', 'web-notes-toggle'])

export function hasPageDispatcherBinding(
  state: import('@/core/commands').KeyboardShortcutsState,
  webNotesShortcutsEnabled = true,
): boolean {
  return GLOBAL_TOOLBOX_COMMANDS.some((command) => {
    if (!getEffectiveBinding(command.id, state)) return false
    if (WEB_NOTES_COMMANDS.has(command.id) && !webNotesShortcutsEnabled) return false
    if (FORM_COMMANDS.has(command.id)) return true
    return !(MANIFEST_COMMAND_IDS as readonly string[]).includes(command.id)
  })
}

async function shouldRegisterPageDispatcher(): Promise<boolean> {
  const webNotes = await loadWebNoteSettings()
  return hasPageDispatcherBinding(shortcutState, webNotes.keyboardShortcutsEnabled)
}

async function syncPageDispatcher(): Promise<void> {
  await syncShortcutContentScripts(await shouldRegisterPageDispatcher())
}

function isWebTab(tab: chrome.tabs.Tab | undefined): tab is chrome.tabs.Tab {
  return Boolean(tab?.url && /^(https?|file):/i.test(tab.url))
}

function primePanelOpen(commandId: string, sender: chrome.runtime.MessageSender): void {
  const def = getToolboxCommand(commandId)
  if (!def?.opensPanel) return
  const windowId = sender.tab?.windowId
  if (windowId == null) return
  void openExtensionPanel({ windowId }).then((opened) => {
    if (!opened) logger.warn('side panel open failed')
  })
}

export function registerShortcuts(): void {
  registerMessageHandler('SHORTCUT_KEY_EVENT', (message, sender) => {
    if (message.type !== 'SHORTCUT_KEY_EVENT') return
    const commandId = findCommandForKeyEvent(message.modifiers, shortcutState, 'global')
    if (!commandId) return { handled: false as const }
    logger.debug('shortcut', commandId)
    primePanelOpen(commandId, sender)
    if (commandId === 'open-command-palette') {
      void requestOpenCommandPalette()
    }
    const tabPromise = isWebTab(sender.tab) ? Promise.resolve(sender.tab) : getActiveWebTab()
    void tabPromise
      .then((tab) => executeToolboxCommand(commandId, tab))
      .catch((error) => logger.warn('shortcut command failed', commandId, error))
    return { handled: true as const }
  })

  void refreshShortcutState().then(syncPageDispatcher)

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return
    if (changes.keyboardShortcuts) {
      const next = changes.keyboardShortcuts.newValue as typeof shortcutState | undefined
      void refreshShortcutState().then(syncPageDispatcher)
      void syncManifestShortcuts(next)
    }
    if (changes['toolbox.webNotes.settings']) {
      void syncPageDispatcher()
    }
  })
}

/**
 * Chrome keeps the keys an install was first given, so after fill and clear swapped keys Chrome may
 * still report Ctrl+Shift+F as "form-clear". The key actually pressed decides, as the app's settings bind it.
 * Only the form pair is resolved: the extra await would cost panel-opening commands their user gesture.
 */
export async function resolveChromeCommand(command: string): Promise<string> {
  if (!FORM_COMMANDS.has(command)) return command
  const commands = await chrome.commands.getAll().catch(() => [] as chrome.commands.Command[])
  const pressed = parseChromeShortcut(commands.find((item) => item.name === command)?.shortcut)
  if (!pressed) return command
  const bound = findCommandForKeyEvent(pressed, await getKeyboardShortcutsState(), 'global')
  return bound && FORM_COMMANDS.has(bound) ? bound : command
}

export async function initShortcutsOnStartup(): Promise<void> {
  await refreshShortcutState()
  await syncManifestShortcuts(shortcutState)
  await syncPageDispatcher()
}
