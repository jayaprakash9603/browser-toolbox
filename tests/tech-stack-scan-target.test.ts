import { describe, expect, it } from 'vitest'

import { documentKeyForTab, normalizeDocumentUrl } from '@/features/tech-stack/scanTarget'

describe('document scan target', () => {
  it('normalizes origin path and search without the hash', () => {
    expect(normalizeDocumentUrl('https://example.com/app?q=1#section')).toBe('https://example.com/app?q=1')
  })

  it('keys a tab by id and normalized URL', () => {
    expect(documentKeyForTab({ id: 42, url: 'https://example.com/x#y' } as chrome.tabs.Tab)).toBe(
      '42:https://example.com/x',
    )
  })
})