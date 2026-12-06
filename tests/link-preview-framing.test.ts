import { describe, expect, it } from 'vitest'

import {
  frameAncestorsAllow,
  frameAncestorsFrom,
  getFrameBlockReason,
} from '@/core/link-preview/framing'

const EXT = 'chrome-extension://hhnejjlimgamhpolpjnjdkdcoclldhli'

describe('getFrameBlockReason', () => {
  it('allows a page with no framing headers', () => {
    expect(getFrameBlockReason({}, EXT)).toBeNull()
  })

  it.each([
    ['DENY', 'X-Frame-Options: DENY'],
    ['SAMEORIGIN', 'X-Frame-Options: SAMEORIGIN'],
    ['allow-from https://a.example', 'X-Frame-Options: ALLOW-FROM'],
  ])('refuses X-Frame-Options %s', (xfo, reason) => {
    expect(getFrameBlockReason({ xFrameOptions: xfo }, EXT)).toBe(reason)
  })

  it('refuses frame-ancestors that do not include the extension', () => {
    const csp = "frame-ancestors 'self' https://cms.example.org/"
    expect(getFrameBlockReason({ contentSecurityPolicy: csp }, EXT)).toBe(
      'Content-Security-Policy: frame-ancestors',
    )
  })

  it('allows frame-ancestors that include wildcard or the extension scheme', () => {
    expect(getFrameBlockReason({ contentSecurityPolicy: 'frame-ancestors *' }, EXT)).toBeNull()
    expect(
      getFrameBlockReason(
        { contentSecurityPolicy: 'default-src self; frame-ancestors chrome-extension:' },
        EXT,
      ),
    ).toBeNull()
  })
})

describe('frameAncestorsFrom', () => {
  it('finds the directive in a policy with other directives', () => {
    expect(frameAncestorsFrom("script-src 'self'; frame-ancestors 'none'")).toEqual(["'none'"])
  })

  it('returns null when there is no frame-ancestors directive', () => {
    expect(frameAncestorsFrom("script-src 'self'")).toBeNull()
  })

  it('checks each comma-separated policy', () => {
    expect(frameAncestorsFrom("script-src 'self', frame-ancestors 'none'")).toEqual(["'none'"])
  })
})

describe('frameAncestorsAllow', () => {
  it('treats an empty directive as none', () => {
    expect(frameAncestorsAllow([], EXT)).toBe(false)
  })

  it('matches the exact extension origin', () => {
    expect(frameAncestorsAllow([EXT], EXT)).toBe(true)
    expect(frameAncestorsAllow(['chrome-extension://otherid'], EXT)).toBe(false)
  })
})
