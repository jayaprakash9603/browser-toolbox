import { getOverlaySession } from './overlaySession'
import { isOwnExtensionPage, isSimulatorPageUrl } from './simulatorPage'

function httpUrl(url: string | undefined): url is string {
  return !!url && /^https?:/i.test(url)
}

function isResponsiveViewerPage(url: string | undefined): boolean {
  return !!url && isOwnExtensionPage(url) && url.includes('/tools/design/responsive-viewer')
}

async function sourceIsSimulator(tabId: number): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(tabId)
    if (isSimulatorPageUrl(tab.url) || isResponsiveViewerPage(tab.url)) return true
  } catch {
    return false
  }
  return (await getOverlaySession(tabId)) != null
}

export async function keepSimulatorPopupInFrame(
  details: chrome.webNavigation.WebNavigationSourceCallbackDetails,
): Promise<void> {
  if (details.sourceFrameId === 0) return
  if (!httpUrl(details.url)) return
  if (isSimulatorPageUrl(details.url) || isOwnExtensionPage(details.url)) return
  if (!(await sourceIsSimulator(details.sourceTabId))) return

  await chrome.tabs.remove(details.tabId).catch(() => undefined)
  await chrome.scripting
    .executeScript({
      target: { tabId: details.sourceTabId, frameIds: [details.sourceFrameId] },
      world: 'MAIN',
      func: (next: string) => {
        try {
          location.assign(next)
        } catch {
          /* frame already gone */
        }
      },
      args: [details.url],
    })
    .catch(() => undefined)
}

/** Device-frame target=_blank / window.open must not become a real tab. */
export function registerSimulatorPopupGuard(): void {
  if (!chrome.webNavigation?.onCreatedNavigationTarget) return
  chrome.webNavigation.onCreatedNavigationTarget.addListener((details) => {
    void keepSimulatorPopupInFrame(details)
  })
}
