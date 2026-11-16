import { toolboxDrawUrl } from '@/core/draw/page'
import { queuePendingLibrary } from '@/core/draw/pendingLibrary'
import { registerMessageHandler } from '@/core/messaging'

export function registerDrawLibrary(): void {
  registerMessageHandler('DRAW_ADD_LIBRARY', async (message) => {
    if (message.type !== 'DRAW_ADD_LIBRARY') return
    await queuePendingLibrary(message.json, message.sourceUrl)
    return { queued: true }
  })

  registerMessageHandler('DRAW_OPEN_PAGE', async () => {
    await chrome.tabs.create({ url: toolboxDrawUrl(), active: true })
    return { opened: true }
  })
}
