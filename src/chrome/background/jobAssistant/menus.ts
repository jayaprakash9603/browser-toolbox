import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { setPanelRouteIntent } from '@/core/panel/navigationSession'
import { isFeatureEnabled } from '@/core/registry/availability'
import { openExtensionPanel } from '@/platform/panel'

import { getPublicState } from '../backend/runtime'

export const JOB_ASSISTANT_TOOL_ID = 'career.job-assistant'
export const JOB_ASSISTANT_ROUTE = '/career/job-assistant'
export const JOB_ASSISTANT_CAPTURE_MENU_ID = 'toolbox.jobAssistant.capture'

export function buildJobAssistantMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  const state = getPublicState()
  const context = {
    connection: state.connection,
    manifest: state.manifest,
    session: state.session,
    disabledModules: new Set(state.settings.disabledModules),
  }
  if (!isFeatureEnabled(context, Date.now(), 'job_assistant.context_menu')) return

  create({
    id: JOB_ASSISTANT_CAPTURE_MENU_ID,
    parentId: 'toolbox.root',
    title: getChromeMessage('contextMenuJobAssistantCapture'),
    contexts: ['page'],
  })
}

export function isJobAssistantMenuItem(menuItemId: string): boolean {
  return menuItemId === JOB_ASSISTANT_CAPTURE_MENU_ID
}

/** Opens Job Assistant; capture runs only after the user confirms in the tool (no background scraping). */
export function handleJobAssistantMenuClick(tab?: chrome.tabs.Tab): Promise<void> {
  const opened =
    tab?.windowId != null
      ? openExtensionPanel({ windowId: tab.windowId, tabId: tab.id })
      : undefined
  return Promise.all([setPanelRouteIntent(JOB_ASSISTANT_ROUTE), opened]).then(() => undefined)
}