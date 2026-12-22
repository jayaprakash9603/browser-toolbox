import type { LinkPreviewKind, LinkSafetyNote, LinkTarget } from './types'

const IMAGE_EXT = /\.(?:png|jpe?g|gif|webp|avif|bmp|svg|ico)$/i
const PDF_EXT = /\.pdf$/i
const VIDEO_EXT = /\.(?:mp4|webm|ogv|ogg|mov|m4v)$/i
const HTML_EXT = /\.html?$/i
const DOMAIN_LIKE = /\b([a-z0-9-]+\.)+[a-z]{2,}\b/i

export interface LinkCandidate {
  /** Raw `href` attribute or resolved `href` property. */
  href: string | null | undefined
  /** Optional MIME hint from the anchor's `type` attribute. */
  type?: string | null
  /** Visible text of the link. */
  label?: string
  /** `download` attribute; downloads are not previewed. */
  download?: boolean
}

/** Inspects the URL only. Browsers' content negotiation is not consulted, so the kind is a best guess. */
export function detectKindFromUrl(url: URL, mimeHint?: string | null): LinkPreviewKind {
  const mime = (mimeHint ?? '').toLowerCase()
  if (url.protocol === 'file:') {
    return HTML_EXT.test(url.pathname) ? 'local-html' : 'local-file'
  }
  if (mime.startsWith('image/') || IMAGE_EXT.test(url.pathname)) return 'image'
  if (mime === 'application/pdf' || PDF_EXT.test(url.pathname)) return 'pdf'
  if (mime.startsWith('video/') || VIDEO_EXT.test(url.pathname)) return 'video'
  return 'website'
}

/**
 * Turns an anchor candidate into a preview target, or `null` when the link must never
 * open a preview (empty, script, mail, phone, same-page fragment, download, invalid).
 */
export function classifyLinkTarget(
  candidate: LinkCandidate,
  pageUrl: string,
  options: { autoDetect?: boolean } = {},
): LinkTarget | null {
  const raw = candidate.href?.trim()
  if (!raw || raw.startsWith('#') || candidate.download) return null

  let target: URL
  let page: URL
  try {
    page = new URL(pageUrl)
    target = new URL(raw, page)
  } catch {
    return null
  }

  if (!['http:', 'https:', 'file:'].includes(target.protocol)) return null

  // Same document, only a fragment differs: scrolling, not a preview target.
  if (
    target.origin === page.origin &&
    target.pathname === page.pathname &&
    target.search === page.search
  ) {
    return null
  }

  const autoDetect = options.autoDetect ?? true
  const kind = autoDetect
    ? detectKindFromUrl(target, candidate.type)
    : target.protocol === 'file:'
      ? detectKindFromUrl(target)
      : 'website'

  return {
    url: target.href,
    kind,
    protocol: target.protocol,
    hostname: target.hostname,
    external: target.hostname !== page.hostname || target.protocol !== page.protocol,
    label: (candidate.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 160),
  }
}

/** Host shown to people: IDNs stay as the browser normalised them (punycode). */
export function getDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/** True when an HTTPS page would load this URL over plain HTTP, which browsers block as mixed content. */
export function isMixedContent(pageUrl: string, targetUrl: string): boolean {
  try {
    return new URL(pageUrl).protocol === 'https:' && new URL(targetUrl).protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * Mount the website iframe in the host page (not inside link-preview.html) so HTTP CSS and cookies
 * are not blocked by a chrome-extension:// ancestor or mixed-content rules.
 */
export function shouldUseHostFrame(pageUrl: string, targetUrl: string): boolean {
  try {
    const page = new URL(pageUrl)
    const target = new URL(targetUrl)
    if (!['http:', 'https:'].includes(page.protocol) || !['http:', 'https:'].includes(target.protocol)) {
      return false
    }
    if (isMixedContent(pageUrl, targetUrl)) return false
    if (page.origin === target.origin) return true
    return page.protocol === 'http:' && target.protocol === 'http:'
  } catch {
    return false
  }
}

/** Same registrable site as the host page; skips embed pre-checks like Link Previewer Pro. */
export function isSameSitePreviewUrl(pageUrl: string, targetUrl: string): boolean {
  try {
    const page = new URL(pageUrl)
    const target = new URL(targetUrl, page)
    if (!['http:', 'https:'].includes(page.protocol) || !['http:', 'https:'].includes(target.protocol)) {
      return false
    }
    if (page.origin === target.origin) return true
    return page.protocol === target.protocol && getSiteKey(page.hostname) === getSiteKey(target.hostname)
  } catch {
    return false
  }
}

function getSiteKey(hostname: string): string {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/\.$/, '')
  if (!host || host === 'localhost' || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return host
  }
  const parts = host.split('.').filter(Boolean)
  if (parts.length <= 2) return host
  const tld = parts.at(-1) ?? ''
  const sld = parts.at(-2) ?? ''
  if (tld.length === 2 && sld.length <= 3 && parts.length >= 3) {
    return parts.slice(-3).join('.')
  }
  return parts.slice(-2).join('.')
}

/**
 * Factual notes only. None of these claims a link is safe; they describe what the URL says.
 */
export function getLinkSafetyNotes(url: string, label = ''): LinkSafetyNote[] {
  const notes: LinkSafetyNote[] = []
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return notes
  }
  if (parsed.protocol === 'http:') {
    notes.push({
      id: 'http',
      message: 'Not encrypted (HTTP). Data sent to this site can be read in transit.',
    })
  }
  if (parsed.username || parsed.password) {
    notes.push({ id: 'credentials', message: 'The URL contains a username or password.' })
  }
  if (url.length > 500) {
    notes.push({ id: 'long-url', message: `Unusually long URL (${url.length} characters).` })
  }
  if (parsed.hostname.startsWith('xn--') || parsed.hostname.includes('.xn--')) {
    notes.push({ id: 'punycode', message: 'Internationalized domain shown in its punycode form.' })
  }
  if (parsed.protocol === 'file:') {
    notes.push({
      id: 'local-file',
      message: 'Local file: only the file-access permission of your browser governs it.',
    })
  }
  const shown = label.match(DOMAIN_LIKE)?.[0]?.toLowerCase()
  if (shown && parsed.hostname && !parsed.hostname.toLowerCase().endsWith(shown)) {
    notes.push({
      id: 'label-mismatch',
      message: `The link text mentions ${shown}, but it points to ${parsed.hostname}.`,
    })
  }
  return notes
}
