import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { classifyLinkTarget } from '@/core/link-preview/url'

/**
 * Dry run of the manual test page: every link in docs/link-preview-test.html is classified exactly
 * as the content script would classify it when the page is opened from a file:// address.
 */
const docsDir = resolve(process.cwd(), 'docs')
const pageUrl = 'file:///D:/Projects/browser-toolbox/docs/link-preview-test.html'
const html = readFileSync(resolve(docsDir, 'link-preview-test.html'), 'utf8')
const doc = new DOMParser().parseFromString(html, 'text/html')

function classify(text: string) {
  const anchor = [...doc.querySelectorAll('a')].find((a) => a.textContent?.trim() === text)
  if (!anchor) throw new Error(`No link named "${text}" on the test page`)
  return classifyLinkTarget(
    {
      href: anchor.getAttribute('href'),
      label: anchor.textContent ?? '',
      download: anchor.hasAttribute('download'),
    },
    pageUrl,
  )
}

describe('link preview manual test page (file:// dry run)', () => {
  it('treats the relative local HTML link as a local, non-external target', () => {
    const target = classify('Relative local HTML page')
    expect(target).not.toBeNull()
    expect(target?.kind).toBe('local-html')
    expect(target?.protocol).toBe('file:')
    expect(target?.external).toBe(false)
    expect(target?.url.endsWith('/docs/link-preview-local-target.html')).toBe(true)
  })

  it('ships the local target page the local link opens', () => {
    expect(existsSync(resolve(docsDir, 'link-preview-local-target.html'))).toBe(true)
  })

  it.each([
    ['GitHub', 'website'],
    ['Google search results', 'website'],
    ['Oracle Java downloads', 'website'],
    ['Wikipedia: Java', 'website'],
    ['PNG image', 'image'],
    ['PDF document', 'pdf'],
    ['MP4 video', 'video'],
  ])('treats "%s" as an external %s link', (text, kind) => {
    const target = classify(text)
    expect(target?.kind).toBe(kind)
    expect(target?.external).toBe(true)
    expect(target?.protocol).toBe('https:')
  })

  it.each(['Same-page anchor', 'Email link', 'Phone link', 'JavaScript link', 'Download link'])(
    'does not open a preview for "%s"',
    (text) => {
      expect(classify(text)).toBeNull()
    },
  )
})
