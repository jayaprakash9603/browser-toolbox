import {
  fetchLibraryItems,
  formatLibraryAddedToast,
  isExtensionLibraryInstallHref,
  libraryUrlFromAddHref,
  referrerIsOurExtension,
} from '@/core/draw/library'

const TOAST_ID = 'one-panel-draw-library-toast'
const TOAST_ONE = 'Added 1 item to Draw. Open the library panel to use this shape.'
const TOAST_OTHER = 'Added {count} items to Draw. Open the library panel to use these shapes.'

function searchParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name)
}

function shouldCaptureInstall(href: string): boolean {
  const id = chrome.runtime.id
  return (
    isExtensionLibraryInstallHref(href, id) ||
    (libraryUrlFromAddHref(href) != null && referrerIsOurExtension(searchParam('referrer'), id))
  )
}

function rewriteInstallLinks(): void {
  const returnUrl = chrome.runtime.getURL('draw.html')
  document.querySelectorAll<HTMLAnchorElement>('a[href*="addLibrary"], a.install-library').forEach((anchor) => {
    if (!shouldCaptureInstall(anchor.href)) return
    const libraryUrl = libraryUrlFromAddHref(anchor.href)
    if (!libraryUrl) return
    anchor.href = `${returnUrl}#addLibrary=${encodeURIComponent(libraryUrl)}`
    anchor.target = '_blank'
    anchor.rel = 'noopener'
  })
}

function toast(text: string, action?: { label: string; onClick: () => void }): void {
  document.getElementById(TOAST_ID)?.remove()
  const banner = document.createElement('div')
  banner.id = TOAST_ID
  banner.setAttribute('role', 'status')
  banner.style.cssText =
    'position:fixed;z-index:2147483647;right:16px;bottom:16px;display:flex;gap:12px;align-items:center;max-width:min(420px,calc(100vw - 32px));padding:12px 14px;border-radius:10px;background:#111827;color:#f9fafb;font:13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.28)'
  const message = document.createElement('p')
  message.textContent = text
  message.style.margin = '0'
  banner.append(message)
  if (action) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = action.label
    button.style.cssText =
      'flex-shrink:0;border:0;border-radius:8px;padding:8px 10px;background:#6366f1;color:#fff;font:600 12px/1 system-ui,sans-serif;cursor:pointer'
    button.addEventListener('click', action.onClick)
    banner.append(button)
  }
  document.body.append(banner)
  window.setTimeout(() => banner.remove(), 10_000)
}

function addedToastText(count: number): string {
  return formatLibraryAddedToast(count, {
    one: chrome.i18n.getMessage('drawLibraryAddedOne') || TOAST_ONE,
    other: chrome.i18n.getMessage('drawLibraryAddedOther') || TOAST_OTHER,
  })
}

async function installFromHref(href: string): Promise<void> {
  const libraryUrl = libraryUrlFromAddHref(href)
  if (!libraryUrl) return
  try {
    const items = await fetchLibraryItems(libraryUrl)
    const response = await chrome.runtime.sendMessage({
      type: 'DRAW_ADD_LIBRARY',
      json: JSON.stringify({ type: 'excalidrawlib', version: 2, libraryItems: items }),
      sourceUrl: libraryUrl,
      count: items.length,
    })
    if (!response?.ok) throw new Error(response?.error || 'failed')
    toast(addedToastText(items.length), {
      label: chrome.i18n.getMessage('drawLibraryOpen') || 'Open Draw',
      onClick: () => {
        void chrome.runtime.sendMessage({ type: 'DRAW_OPEN_PAGE' })
      },
    })
  } catch {
    toast(chrome.i18n.getMessage('drawLibraryFailed') || 'Could not add this library to Draw.')
  }
}

function onActivate(event: Event): void {
  const anchor = (event.target as Element | null)?.closest?.('a')
  if (!anchor?.href || !shouldCaptureInstall(anchor.href)) return
  event.preventDefault()
  event.stopImmediatePropagation()
  void installFromHref(anchor.href)
}

rewriteInstallLinks()
const observer = new MutationObserver(() => rewriteInstallLinks())
observer.observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener('click', onActivate, true)
document.addEventListener('auxclick', onActivate, true)
