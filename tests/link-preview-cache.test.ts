import { describe, expect, it } from 'vitest'

import { PreviewMetadataCache } from '@/chrome/content/linkPreview/cache'

describe('PreviewMetadataCache', () => {
  it('expires entries after the TTL', () => {
    let now = 0
    const cache = new PreviewMetadataCache(1000, 10, () => now)
    cache.set('https://a.test', { title: 'A', kind: 'website' })
    now = 999
    expect(cache.get('https://a.test')?.title).toBe('A')
    now = 1000
    expect(cache.get('https://a.test')).toBeUndefined()
    expect(cache.size).toBe(0)
  })

  it('evicts the oldest entry beyond the size limit', () => {
    const cache = new PreviewMetadataCache(60_000, 2, () => 0)
    cache.set('one', { title: '1', kind: 'website' })
    cache.set('two', { title: '2', kind: 'website' })
    cache.set('three', { title: '3', kind: 'image' })
    expect(cache.get('one')).toBeUndefined()
    expect(cache.get('three')?.kind).toBe('image')
    expect(cache.size).toBe(2)
  })

  it('clears everything on demand', () => {
    const cache = new PreviewMetadataCache()
    cache.set('x', { title: 'x', kind: 'pdf' })
    cache.clear()
    expect(cache.size).toBe(0)
  })
})
