import { describe, expect, it } from 'vitest'

import { createPageRecord, isExcludedHost, matchingUrl, pageIdFor, parsePageUrl } from '@/core/webNotes/url'

describe('web notes URL normalizer', () => {
  it('strips tracking parameters in normalized mode', () => {
    const parsed = parsePageUrl('https://example.com/blog/react?utm_source=google&ref=home&topic=hooks')
    expect(parsed).toBeTruthy()
    expect(matchingUrl(parsed!, 'normalized')).toBe('https://example.com/blog/react?topic=hooks')
    expect(matchingUrl(parsed!, 'exact')).toBe(
      'https://example.com/blog/react?utm_source=google&ref=home&topic=hooks',
    )
    expect(matchingUrl(parsed!, 'domain')).toBe('https://example.com')
  })

  it('treats tracking-only query strings as the same page', () => {
    const tracked = parsePageUrl('https://example.com/blog/react?utm_source=google&fbclid=abc')
    const clean = parsePageUrl('https://example.com/blog/react')
    expect(pageIdFor(tracked!, 'normalized')).toBe(pageIdFor(clean!, 'normalized'))
    expect(pageIdFor(tracked!, 'exact')).not.toBe(pageIdFor(clean!, 'exact'))
  })

  it('keeps domain notes on a separate page id', () => {
    const parsed = parsePageUrl('https://docs.example.com/guide/one')
    expect(pageIdFor(parsed!, 'normalized')).toMatch(/^p:/)
    expect(pageIdFor(parsed!, 'domain', 'domain')).toBe('d:docs.example.com')
  })

  it('never merges different pathnames', () => {
    const a = createPageRecord('https://example.com/a', 'A', 'normalized')
    const b = createPageRecord('https://example.com/b', 'B', 'normalized')
    expect(a?.id).not.toBe(b?.id)
  })

  it('matches excluded hosts including subdomains', () => {
    expect(isExcludedHost('mail.google.com', ['google.com'])).toBe(true)
    expect(isExcludedHost('example.com', ['google.com'])).toBe(false)
  })

  it('rejects restricted schemes', () => {
    expect(parsePageUrl('chrome://extensions')).toBeNull()
    expect(parsePageUrl('https://ok.example/path')).toBeTruthy()
  })

  it('treats hash routes as distinct SPA pages', () => {
    const users = parsePageUrl('https://app.example/dashboard#/users')
    const settings = parsePageUrl('https://app.example/dashboard#/settings')
    expect(pageIdFor(users!, 'normalized')).not.toBe(pageIdFor(settings!, 'normalized'))
    expect(matchingUrl(users!, 'normalized')).toBe('https://app.example/dashboard#/users')
  })
})
