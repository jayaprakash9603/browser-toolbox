import { LINK_PREVIEW_CACHE_LIMIT, LINK_PREVIEW_CACHE_TTL_MS } from '@/core/link-preview/constants'
import type { LinkPreviewKind } from '@/core/link-preview/types'

/** Only safe, page-independent metadata is cached. No page bodies, no cookies, no responses. */
export interface PreviewMetadata {
  title: string
  kind: LinkPreviewKind
}

/**
 * In-memory metadata cache with expiry and a hard size cap (oldest entry evicted first).
 * Nothing is written to storage; a page reload clears it.
 */
export class PreviewMetadataCache {
  private readonly entries = new Map<string, { value: PreviewMetadata; expires: number }>()
  private readonly ttlMs: number
  private readonly limit: number
  private readonly now: () => number

  constructor(
    ttlMs = LINK_PREVIEW_CACHE_TTL_MS,
    limit = LINK_PREVIEW_CACHE_LIMIT,
    now: () => number = () => Date.now(),
  ) {
    this.ttlMs = ttlMs
    this.limit = limit
    this.now = now
  }

  get(url: string): PreviewMetadata | undefined {
    const entry = this.entries.get(url)
    if (!entry) return undefined
    if (entry.expires <= this.now()) {
      this.entries.delete(url)
      return undefined
    }
    return entry.value
  }

  set(url: string, value: PreviewMetadata): void {
    this.entries.delete(url)
    this.entries.set(url, { value, expires: this.now() + this.ttlMs })
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
  }

  clear(): void {
    this.entries.clear()
  }

  get size(): number {
    return this.entries.size
  }
}
