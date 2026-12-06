/** Largest page body read for metadata; the head of a page holds everything the card uses. */
export const LINK_PAGE_MAX_CHARS = 350_000

export type LinkPageFetchResult =
  | {
      ok: true
      status: number
      finalUrl: string
      contentType: string
      /** Why the browser will refuse to frame this page, or null when it may be shown. */
      frameBlockReason: string | null
      /** The HTML head and body, capped at LINK_PAGE_MAX_CHARS; null for non-HTML responses. */
      html: string | null
      /** The image as a data URL when the response is an image of a sensible size; otherwise null. */
      dataUrl: string | null
    }
  | { ok: false; reason: 'invalid' | 'no-access' | 'timeout' | 'network' }
