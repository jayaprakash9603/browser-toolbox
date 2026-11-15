const TOOL_PATH = '/tools/design/responsive-viewer'

export function isSimulatorStudioSearch(search: string): boolean {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return query.get('studio') === '1'
}

export function simulatorStudioHash(params: { url?: string; device?: string; layout?: string } = {}): string {
  const query = new URLSearchParams()
  query.set('studio', '1')
  if (params.url) query.set('url', params.url)
  if (params.device) query.set('device', params.device)
  if (params.layout) query.set('layout', params.layout)
  return `${TOOL_PATH}?${query.toString()}`
}

export function simulatorStudioUrl(params: { url?: string; device?: string; layout?: string } = {}): string {
  const base = typeof chrome !== 'undefined' && chrome.runtime?.getURL ? chrome.runtime.getURL('index.html') : 'index.html'
  return `${base}#${simulatorStudioHash(params)}`
}

export function studioParamsFromSearch(search: string): { url: string | null; device: string | null; layout: string | null } {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const url = query.get('url')
  const device = query.get('device')
  const layout = query.get('layout')
  return {
    url: url && url.trim() ? url : null,
    device: device && device.trim() ? device : null,
    layout: layout && layout.trim() ? layout : null,
  }
}

/** Old studio=1 callers open the mobile-simulator overlay or simulator.html tab. */
export function openSimulatorStudio(params: { url?: string; device?: string; layout?: string } = {}): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    void chrome.runtime
      .sendMessage({
        type: 'SIMULATOR_OPEN_OVERLAY',
        url: params.url,
        deviceId: params.device,
      })
      .catch(() => undefined)
    return
  }
  const url = simulatorStudioUrl(params)
  window.location.assign(url)
}
