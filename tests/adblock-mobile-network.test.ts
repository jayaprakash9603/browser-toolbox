import { describe, expect, it } from 'vitest'

import { buildMobileIndex, shouldBlockRequest } from '@/chrome/background/adblock/mobileNetwork'

const index = buildMobileIndex([
  { action: { type: 'block' }, condition: { requestDomains: ['ads.example.com'] } },
  { action: { type: 'block' }, condition: { urlFilter: '||tracker.test^', resourceTypes: ['script'] } },
  { action: { type: 'allow' }, condition: { requestDomains: ['ads.example.com'], initiatorDomains: ['friendly.test'] } },
])

describe('mobile network fallback', () => {
  it('blocks a listed ad domain and its subdomains', () => {
    expect(shouldBlockRequest(index, { url: 'https://ads.example.com/a.js', type: 'script', initiatorUrl: 'https://news.test/' })).toBe(true)
    expect(shouldBlockRequest(index, { url: 'https://x.ads.example.com/a.js', type: 'image', initiatorUrl: 'https://news.test/' })).toBe(true)
  })

  it('honours domain-anchored filters with resource types', () => {
    expect(shouldBlockRequest(index, { url: 'https://tracker.test/p.js', type: 'script', initiatorUrl: 'https://news.test/' })).toBe(true)
    expect(shouldBlockRequest(index, { url: 'https://tracker.test/p.png', type: 'image', initiatorUrl: 'https://news.test/' })).toBe(false)
  })

  it('lets allow rules exempt a matching initiator', () => {
    expect(shouldBlockRequest(index, { url: 'https://ads.example.com/a.js', type: 'script', initiatorUrl: 'https://friendly.test/' })).toBe(false)
  })

  it('never blocks main frame navigations or unrelated hosts', () => {
    expect(shouldBlockRequest(index, { url: 'https://ads.example.com/', type: 'main_frame' })).toBe(false)
    expect(shouldBlockRequest(index, { url: 'https://news.test/', type: 'script' })).toBe(false)
  })
})
