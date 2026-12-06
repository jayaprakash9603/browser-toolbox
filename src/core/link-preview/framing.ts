export interface FramingHeaders {
  xFrameOptions?: string | null
  contentSecurityPolicy?: string | null
}

/**
 * Why a page cannot be shown inside the card, decided from its response headers, or null when the
 * browser should allow the frame. The card's parent is an extension page, so `'self'` and any
 * website origin never match it.
 */
export function getFrameBlockReason(headers: FramingHeaders, parentOrigin: string): string | null {
  const xfo = headers.xFrameOptions?.trim().toLowerCase() ?? ''
  if (xfo.startsWith('deny')) return 'X-Frame-Options: DENY'
  if (xfo.startsWith('sameorigin')) return 'X-Frame-Options: SAMEORIGIN'
  if (xfo.startsWith('allow-from')) return 'X-Frame-Options: ALLOW-FROM'

  const ancestors = frameAncestorsFrom(headers.contentSecurityPolicy ?? '')
  if (ancestors && !frameAncestorsAllow(ancestors, parentOrigin)) {
    return 'Content-Security-Policy: frame-ancestors'
  }
  return null
}

/** The source list of the first frame-ancestors directive in a CSP header, or null when there is none. */
export function frameAncestorsFrom(csp: string): string[] | null {
  // Several policies can arrive joined by commas; each is checked on its own.
  for (const policy of csp.split(',')) {
    for (const directive of policy.split(';')) {
      const [name, ...values] = directive.trim().split(/\s+/)
      if (name?.toLowerCase() === 'frame-ancestors') return values
    }
  }
  return null
}

export function frameAncestorsAllow(sources: string[], parentOrigin: string): boolean {
  // An empty directive means 'none' in the CSP specification.
  if (sources.length === 0) return false
  const list = sources.map((source) => source.toLowerCase())
  if (list.includes("'none'")) return false
  if (list.includes('*')) return true
  const origin = parentOrigin.toLowerCase()
  return list.some(
    (source) =>
      source === origin ||
      (source === 'chrome-extension:' && origin.startsWith('chrome-extension:')),
  )
}
