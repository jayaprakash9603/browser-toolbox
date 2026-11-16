import { openDrawForLibrary } from '@/core/draw/page'
import { queuePendingLibrary } from '@/core/draw/pendingLibrary'
import { registerMessageHandler } from '@/core/messaging'

export function registerDrawLibrary(): void {
  registerMessageHandler('DRAW_ADD_LIBRARY', async (message) => {
    if (message.type !== 'DRAW_ADD_LIBRARY') return
    await queuePendingLibrary(message.json, message.sourceUrl, message.count)
    return { queued: true, count: message.count ?? 0 }
  })

  registerMessageHandler('DRAW_OPEN_PAGE', async () => {
    await openDrawForLibrary()
    return { opened: true }
  })
}
