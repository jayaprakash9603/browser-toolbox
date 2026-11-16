import { addLibraryItems, drawPageUrl, getLastDrawingId, parseLibraryJson, toolboxDrawUrl } from '@/core/draw'
import { registerMessageHandler } from '@/core/messaging'

async function openDrawPageTab(): Promise<{ opened: true }> {
  const lastId = await getLastDrawingId()
  await chrome.tabs.create({ url: lastId ? drawPageUrl(lastId) : toolboxDrawUrl(), active: true })
  return { opened: true }
}

export function registerDrawLibrary(): void {
  registerMessageHandler('DRAW_ADD_LIBRARY', async (message) => {
    if (message.type !== 'DRAW_ADD_LIBRARY') return
    return addLibraryItems(parseLibraryJson(message.json))
  })

  registerMessageHandler('DRAW_OPEN_PAGE', async () => openDrawPageTab())
}
