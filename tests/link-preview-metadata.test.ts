import { describe, expect, it } from 'vitest'

import { parseLinkMetadata } from '@/core/link-preview/metadata'

const PAGE = 'https://shop.example.org/products/42?ref=1'

describe('parseLinkMetadata', () => {
  it('prefers Open Graph and Twitter tags over the document title', () => {
    const html = `<html><head>
      <title>  Plain   title  </title>
      <meta property="og:title" content="Open Graph title" />
      <meta name="twitter:title" content="Twitter title" />
      <meta property="og:site_name" content="Example Shop" />
      <meta name="description" content="  A useful   description. " />
      <meta property="og:image" content="/img/card.png" />
    </head></html>`
    const page = parseLinkMetadata(html, PAGE)
    expect(page.title).toBe('Open Graph title')
    expect(page.siteName).toBe('Example Shop')
    expect(page.description).toBe('A useful description.')
    expect(page.image).toBe('https://shop.example.org/img/card.png')
  })

  it('falls back to the document title, then the domain', () => {
    expect(parseLinkMetadata('<title>Only a title</title>', PAGE).title).toBe('Only a title')
    const empty = parseLinkMetadata(null, PAGE)
    expect(empty.title).toBe('shop.example.org')
    expect(empty.siteName).toBe('shop.example.org')
    expect(empty.description).toBe('')
    expect(empty.image).toBeNull()
  })

  it('resolves the favicon, or uses /favicon.ico when none is declared', () => {
    const withIcon = parseLinkMetadata('<link rel="icon" href="icons/f.png">', PAGE)
    expect(withIcon.favicon).toBe('https://shop.example.org/products/icons/f.png')
    expect(parseLinkMetadata('<p>x</p>', PAGE).favicon).toBe('https://shop.example.org/favicon.ico')
  })

  it('ignores non-web image and icon URLs', () => {
    const html = '<meta property="og:image" content="javascript:alert(1)">'
    expect(parseLinkMetadata(html, PAGE).image).toBeNull()
  })
})
