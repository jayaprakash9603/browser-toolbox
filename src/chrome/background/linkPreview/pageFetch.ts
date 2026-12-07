import { getFrameBlockReason } from '@/core/link-preview/framing'
import { LINK_PAGE_MAX_CHARS, type LinkPageFetchResult } from '@/core/link-preview/pageFetch'

const FETCH_TIMEOUT_MS = 9000
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Reads an image response into a data URL, or null when it is too large to be worth showing. */
async function readImageDataUrl(response: Response, contentType: string): Promise<string | null> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > MAX_IMAGE_BYTES) {
    await response.body?.cancel().catch(() => undefined)
    return null
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength > MAX_IMAGE_BYTES) return null
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return `data:${contentType.split(';')[0]};base64,${btoa(binary)}`
}

/** Reads at most `limit` characters, then stops the download. */
async function readCapped(response: Response, limit: number): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (text.length < limit) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
  return text.slice(0, limit)
}

/**
 * Fetches a page from the extension's background, which needs site access for the target origin.
 * Session cookies are sent only when the user opted into authenticated previews. The response
 * headers are read to decide whether the browser will allow the page inside the card.
 */
export async function fetchLinkPage(
  url: string,
  parentOrigin: string,
  useSessionCookies = false,
): Promise<LinkPageFetchResult> {
  let target: URL
  try {
    target = new URL(url)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:')
    return { ok: false, reason: 'invalid' }

  const granted = await chrome.permissions
    .contains({ origins: [`${target.origin}/*`] })
    .catch(() => false)
  if (!granted) return { ok: false, reason: 'no-access' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(target.href, {
      credentials: useSessionCookies ? 'include' : 'omit',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
    })
    const contentType = response.headers.get('content-type') ?? ''
    const frameBlockReason = getFrameBlockReason(
      {
        xFrameOptions: response.headers.get('x-frame-options'),
        contentSecurityPolicy: response.headers.get('content-security-policy'),
      },
      parentOrigin,
    )
    const isHtml = /html/i.test(contentType)
    const isImage = /^image\//i.test(contentType)
    const html = isHtml ? await readCapped(response, LINK_PAGE_MAX_CHARS) : null
    const dataUrl = isImage && response.ok ? await readImageDataUrl(response, contentType) : null
    if (!isHtml && !dataUrl) await response.body?.cancel().catch(() => undefined)
    return {
      ok: true,
      status: response.status,
      finalUrl: response.url || target.href,
      contentType,
      frameBlockReason,
      html,
      dataUrl,
    }
  } catch {
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'network' }
  } finally {
    clearTimeout(timer)
  }
}
