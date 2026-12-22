import { describe, expect, it } from 'vitest'

import {
  classifyLinkTarget,
  getLinkSafetyNotes,
  isMixedContent,
  isSameSitePreviewUrl,
  shouldUseHostFrame,
} from '@/core/link-preview/url'

const PAGE = 'https://example.com/articles/index.html'

describe('classifyLinkTarget', () => {
  it('resolves relative, absolute and query/hash URLs against the page', () => {
    expect(classifyLinkTarget({ href: '../guides/x?y=1#top' }, PAGE)?.url).toBe(
      'https://example.com/guides/x?y=1#top',
    )
    expect(classifyLinkTarget({ href: '//cdn.example.net/a' }, PAGE)?.url).toBe(
      'https://cdn.example.net/a',
    )
    expect(classifyLinkTarget({ href: 'https://other.test/p' }, PAGE)?.external).toBe(true)
    expect(classifyLinkTarget({ href: '/same' }, PAGE)?.external).toBe(false)
  })

  it('skips empty, script, mail, phone, data and download links', () => {
    for (const href of [
      '',
      '   ',
      'javascript:void(0)',
      'mailto:a@b.c',
      'tel:+1555',
      'data:text/html,x',
      'blob:https://example.com/id',
      'chrome://settings',
    ]) {
      expect(classifyLinkTarget({ href }, PAGE), href).toBeNull()
    }
    expect(classifyLinkTarget({ href: '/file.zip', download: true }, PAGE)).toBeNull()
  })

  it('skips same-document fragment links but keeps other pages', () => {
    expect(classifyLinkTarget({ href: '#section' }, PAGE)).toBeNull()
    expect(
      classifyLinkTarget({ href: 'https://example.com/articles/index.html#faq' }, PAGE),
    ).toBeNull()
    expect(
      classifyLinkTarget({ href: 'https://example.com/articles/other.html' }, PAGE)?.kind,
    ).toBe('website')
  })

  it('detects content kinds from path and MIME hints', () => {
    expect(classifyLinkTarget({ href: '/pic/cat.JPG' }, PAGE)?.kind).toBe('image')
    expect(classifyLinkTarget({ href: '/docs/spec.pdf?download=0' }, PAGE)?.kind).toBe('pdf')
    expect(classifyLinkTarget({ href: '/clip.mp4' }, PAGE)?.kind).toBe('video')
    expect(classifyLinkTarget({ href: '/stream', type: 'video/webm' }, PAGE)?.kind).toBe('video')
    expect(classifyLinkTarget({ href: '/page', type: 'application/pdf' }, PAGE)?.kind).toBe('pdf')
    expect(classifyLinkTarget({ href: '/pic/cat.jpg' }, PAGE, { autoDetect: false })?.kind).toBe(
      'website',
    )
  })

  it('classifies file URLs as local HTML or local files', () => {
    expect(classifyLinkTarget({ href: 'file:///C:/site/index.html' }, PAGE)?.kind).toBe(
      'local-html',
    )
    expect(classifyLinkTarget({ href: 'file:///C:/data/report.xlsx' }, PAGE)?.kind).toBe(
      'local-file',
    )
  })

  it('keeps the visible label, trimmed and capped', () => {
    const long = 'word '.repeat(80)
    const target = classifyLinkTarget({ href: '/x', label: `  ${long}  ` }, PAGE)
    expect(target?.label.length).toBeLessThanOrEqual(160)
    expect(target?.label.startsWith('word word')).toBe(true)
  })
})

describe('isMixedContent', () => {
  it('flags HTTP targets opened from HTTPS pages only', () => {
    expect(isMixedContent('https://a.test/', 'http://b.test/')).toBe(true)
    expect(isMixedContent('http://a.test/', 'http://b.test/')).toBe(false)
    expect(isMixedContent('https://a.test/', 'https://b.test/')).toBe(false)
  })
})

describe('shouldUseHostFrame', () => {
  it('uses a host-mounted iframe for same-origin and HTTP-on-HTTP previews', () => {
    expect(
      shouldUseHostFrame(
        'http://jenkins.test/job/1/overview.html',
        'http://jenkins.test/job/1/report-feature_a.html',
      ),
    ).toBe(true)
    expect(
      shouldUseHostFrame('https://docs.test/a', 'https://docs.test/b'),
    ).toBe(true)
    expect(
      shouldUseHostFrame('http://one.test/', 'http://two.test/'),
    ).toBe(true)
  })

  it('does not use a host-mounted iframe for HTTPS-on-HTTP or non-http URLs', () => {
    expect(shouldUseHostFrame('https://a.test/', 'http://b.test/')).toBe(false)
    expect(shouldUseHostFrame('file:///x', 'file:///y')).toBe(false)
  })
})

describe('isSameSitePreviewUrl', () => {
  it('treats same origin and registrable siblings as same site', () => {
    expect(isSameSitePreviewUrl('https://www.example.com/a', 'https://example.com/b')).toBe(true)
    expect(isSameSitePreviewUrl('http://jenkins.test/a', 'http://jenkins.test/b')).toBe(true)
    expect(isSameSitePreviewUrl('https://a.test/x', 'https://b.test/y')).toBe(false)
  })
})

describe('getLinkSafetyNotes', () => {
  it('reports facts, never a safety verdict', () => {
    const notes = getLinkSafetyNotes('http://user:pw@bank.example/login', 'bank.example')
    const ids = notes.map((note) => note.id)
    expect(ids).toContain('http')
    expect(ids).toContain('credentials')
    expect(notes.some((note) => /safe/i.test(note.message) && !/not/i.test(note.message))).toBe(
      false,
    )
  })

  it('flags label and destination domain mismatches', () => {
    const notes = getLinkSafetyNotes('https://evil.example/x', 'paypal.com')
    expect(notes.map((note) => note.id)).toContain('label-mismatch')
    expect(
      getLinkSafetyNotes('https://www.paypal.com/x', 'paypal.com').map((n) => n.id),
    ).not.toContain('label-mismatch')
  })

  it('returns nothing for an unparseable URL', () => {
    expect(getLinkSafetyNotes('not a url')).toEqual([])
  })
})
