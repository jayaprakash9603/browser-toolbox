/**
 * Static content-script entry for Link Preview (top frame, document_idle).
 *
 * This file stays tiny on purpose: it reads the setting and only then imports the runtime chunk.
 * With the feature off, a page pays for one storage read and two listeners, nothing else.
 */
import { STORAGE_KEYS } from '@/core/constants'
import { FRAME_READY_TYPE, FRAME_URL_TYPE, FRAME_WATCH_TYPE, LINK_PREVIEW_SOURCE } from '@/core/link-preview/protocol'
import { normalizeLinkPreviewSettings } from '@/core/link-preview/settings'
import { isExtensionMessage } from '@/core/messaging/types'

type LinkPreviewRuntime = typeof import('./runtime')

const BOOTED_FLAG = '__TBX_LINK_PREVIEW_BOOTED__'
const scope = window as unknown as Record<string, unknown>
const FRAME_URL_POLL_MS = 800

/**
 * Inside a framed website, only report readiness to the card page. The target origin is the
 * extension's own origin, so the browser delivers the message to our card and to no one else.
 * A page Chrome refused to render never runs this script, which is how the card detects blocking.
 */
function postToCard(type: string, fields: Record<string, unknown> = {}): void {
  const origin = new URL(chrome.runtime.getURL('')).origin
  window.parent.postMessage({ source: LINK_PREVIEW_SOURCE, type, ...fields }, origin)
}

function watchFrameLocation(): void {
  let lastUrl = location.href
  const report = () => {
    if (location.href === lastUrl) return
    lastUrl = location.href
    postToCard(FRAME_URL_TYPE, { url: lastUrl })
  }
  window.addEventListener('popstate', report)
  window.addEventListener('hashchange', report)
  window.setInterval(report, FRAME_URL_POLL_MS)
}

function listenForCardWatch(): void {
  let watching = false
  window.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { source?: string; type?: string } | null
    if (watching || event.source !== window.parent || data?.source !== LINK_PREVIEW_SOURCE) return
    if (data.type !== FRAME_WATCH_TYPE) return
    watching = true
    watchFrameLocation()
  })
}

if (window.top !== window) {
  if (window.parent !== window) {
    listenForCardWatch()
    postToCard(FRAME_READY_TYPE, { url: location.href })
  }
} else if (!scope[BOOTED_FLAG]) {
  scope[BOOTED_FLAG] = true
  let runtimePromise: Promise<LinkPreviewRuntime> | null = null
  const loadRuntime = () => (runtimePromise ??= import('./runtime'))

  const apply = async (raw: unknown): Promise<void> => {
    const settings = normalizeLinkPreviewSettings(raw)
    if (settings.enabled) {
      ;(await loadRuntime()).start(settings)
    } else if (runtimePromise) {
      ;(await runtimePromise).stop()
    }
  }

  chrome.storage.local.get(STORAGE_KEYS.linkPreview).then(
    (result) => void apply(result[STORAGE_KEYS.linkPreview]),
    () => undefined,
  )

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(STORAGE_KEYS.linkPreview in changes)) return
    void apply(changes[STORAGE_KEYS.linkPreview].newValue)
  })

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw) || raw.type !== 'LINK_PREVIEW_OPEN') return false
    void chrome.storage.local.get(STORAGE_KEYS.linkPreview).then(async (result) => {
      const settings = normalizeLinkPreviewSettings(result[STORAGE_KEYS.linkPreview])
      if (!settings.enabled || !settings.contextMenuEnabled) return
      const runtime = await loadRuntime()
      runtime.start(settings)
      runtime.openFromMenu(raw.url)
    })
    sendResponse({ ok: true })
    return false
  })
}
