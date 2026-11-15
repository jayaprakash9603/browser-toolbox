const FRAME_PREFIX = '__msim:'

function extensionReferrer(referrer: string): boolean {
  return referrer.startsWith('chrome-extension://') || referrer.startsWith('moz-extension://')
}

/** Device iframes in the mobile-simulator UI, including Compact Viewer previews. */
export function isDevicePreviewFrame(): boolean {
  if (window === window.top) return false
  if (window.name.startsWith(FRAME_PREFIX)) return true
  return extensionReferrer(document.referrer)
}

function httpUrl(href: string): string | null {
  try {
    const next = new URL(href, location.href)
    if (next.protocol === 'http:' || next.protocol === 'https:') return next.href
  } catch {
    /* ignore */
  }
  return null
}

function go(href: string): boolean {
  const next = httpUrl(href)
  if (!next) return false
  location.assign(next)
  return true
}

function linkOf(event: Event): HTMLAnchorElement | HTMLAreaElement | null {
  const path = event.composedPath()
  for (const node of path) {
    if (node instanceof HTMLAnchorElement || node instanceof HTMLAreaElement) return node
  }
  const target = event.target
  if (!(target instanceof Element)) return null
  return target.closest('a, area')
}

function leavesFrame(link: HTMLAnchorElement | HTMLAreaElement, event: MouseEvent): boolean {
  if (event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey) return true
  const target = (
    link.getAttribute('target') ||
    document.querySelector('base')?.getAttribute('target') ||
    ''
  ).toLowerCase()
  return target !== '' && target !== '_self'
}

function onPointerNav(event: MouseEvent): void {
  if (event.defaultPrevented) return
  const link = linkOf(event)
  if (!link) return
  if (!leavesFrame(link, event)) return
  const href = link.getAttribute('href') || link.href
  if (!href || /^javascript:/i.test(href)) return
  if (href.startsWith('#')) {
    event.preventDefault()
    event.stopPropagation()
    location.hash = href
    return
  }
  if (!go(href) && !go(link.href)) return
  event.preventDefault()
  event.stopPropagation()
}

function onSubmit(event: Event): void {
  const form = event.target
  if (!(form instanceof HTMLFormElement)) return
  const target = (form.target || '').toLowerCase()
  if (target && target !== '_self') form.setAttribute('target', '_self')
}

/**
 * Clicks and window.open inside a device iframe stay in that iframe. They must not open a
 * real browser tab — the simulator is the page.
 */
export function installKeepInDeviceFrame(): void {
  if (!isDevicePreviewFrame()) return

  window.open = ((url?: string | URL) => {
    if (url == null || url === '' || url === 'about:blank') return window
    go(String(url))
    return window
  }) as typeof window.open

  document.addEventListener('click', onPointerNav, true)
  document.addEventListener('auxclick', onPointerNav, true)
  document.addEventListener('submit', onSubmit, true)
}
