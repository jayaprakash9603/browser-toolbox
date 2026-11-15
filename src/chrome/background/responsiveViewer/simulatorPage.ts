import { canOverlaySimulatorOnTab } from './overlayTypes'

export const SIMULATOR_PAGE = 'simulator.html'

export function simulatorPageUrl(params: { url?: string; device?: string } = {}): string {
  const base = chrome.runtime.getURL(SIMULATOR_PAGE)
  const query = new URLSearchParams()
  if (params.url) query.set('url', params.url)
  if (params.device) query.set('device', params.device)
  const serialized = query.toString()
  return serialized ? `${base}?${serialized}` : base
}

export function isSimulatorPageUrl(url: string | undefined): boolean {
  if (!url) return false
  const page = chrome.runtime.getURL(SIMULATOR_PAGE)
  return url === page || url.startsWith(`${page}?`) || url.includes(`/${SIMULATOR_PAGE}`)
}

export function isOwnExtensionPage(url: string | undefined): boolean {
  if (!url) return false
  if (isSimulatorPageUrl(url)) return true
  const index = chrome.runtime.getURL('index.html')
  if (url === index || url.startsWith(`${index}#`) || url.startsWith(`${index}?`)) return true
  const id = chrome.runtime.id
  return Boolean(id) && url.startsWith(`chrome-extension://${id}/`)
}

function isHttpUrl(url: string | undefined): url is string {
  return !!url && /^https?:/i.test(url)
}

export async function findOverlayTab(
  from: chrome.tabs.Tab | undefined,
  url: string | undefined,
): Promise<chrome.tabs.Tab | undefined> {
  const simulate = isHttpUrl(url)
    ? url
    : url == null || url === ''
      ? isHttpUrl(from?.url)
        ? from.url
        : undefined
      : undefined
  if (!simulate) return undefined
  if (from && canOverlaySimulatorOnTab(from.url, simulate)) return from
  let origin: string
  try {
    origin = new URL(simulate).origin
  } catch {
    return undefined
  }
  const tabs = await chrome.tabs.query({})
  return tabs.find(
    (tab) =>
      tab.id != null &&
      tab.url?.startsWith(origin) &&
      canOverlaySimulatorOnTab(tab.url, simulate),
  )
}

export async function openOrFocusSimulatorPage(
  params: { url?: string; device?: string },
  from?: chrome.tabs.Tab,
): Promise<void> {
  const href = simulatorPageUrl(params)
  const tabs = await chrome.tabs.query({})
  const existing = tabs.find((tab) => isSimulatorPageUrl(tab.url))
  if (existing?.id != null) {
    await chrome.tabs.update(existing.id, { active: true, url: href })
    return
  }
  if (from?.id != null && isOwnExtensionPage(from.url) && !isSimulatorPageUrl(from.url)) {
    await chrome.tabs.update(from.id, { url: href })
    return
  }
  await chrome.tabs.create({ url: href })
}
