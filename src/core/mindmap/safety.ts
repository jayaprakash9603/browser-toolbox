/** Link policy shared by the editor, the Markdown renderer, and tests. Matches the schema's allow list. */
export const SAFE_LINK_PROTOCOLS: ReadonlySet<string> = new Set(['https:', 'http:', 'mailto:'])

const MAX_LINK_LENGTH = 2048

/** True only for absolute http, https, or mailto URLs without control characters or whitespace. */
export function isSafeLinkUrl(url: string): boolean {
  if (url.length === 0 || url.length > MAX_LINK_LENGTH) return false
  for (let index = 0; index < url.length; index += 1) {
    const code = url.charCodeAt(index)
    if (code <= 0x20 || code === 0x7f) return false
  }
  try {
    return SAFE_LINK_PROTOCOLS.has(new URL(url).protocol)
  } catch {
    return false
  }
}
