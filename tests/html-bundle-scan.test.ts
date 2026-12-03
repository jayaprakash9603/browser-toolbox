import { describe, expect, it } from 'vitest'

import type { HtmlLinkCandidate } from '@/core/engines/htmlArchive'
import { upsertFetchedEntry, visibleFetchedEntries } from '@/tools/web/html-bundle/scan-messages'

function entry(name: string, label = name): HtmlLinkCandidate {
  return {
    id: `https://ci.example.com/r/${name}`,
    href: name,
    resolvedUrl: `https://ci.example.com/r/${name}`,
    label,
    sameFolder: true,
    filename: name,
  }
}

describe('html bundle scan stream helpers', () => {
  it('appends a new fetched page without dropping earlier rows', () => {
    const first = upsertFetchedEntry([], entry('a.html'))
    const second = upsertFetchedEntry(first, entry('b.html'))
    expect(second.map((item) => item.filename)).toEqual(['a.html', 'b.html'])
  })

  it('updates a title in place without reordering', () => {
    const start = [entry('a.html', 'a'), entry('b.html', 'b')]
    const next = upsertFetchedEntry(start, entry('a.html', 'Feature A'))
    expect(next.map((item) => item.label)).toEqual(['Feature A', 'b'])
    expect(upsertFetchedEntry(next, entry('a.html', 'Feature A'))).toBe(next)
  })

  it('exposes only fetched rows while scanning, then the full list', () => {
    const pages = [entry('a.html'), entry('b.html'), entry('c.html')]
    const ready = new Set(['https://ci.example.com/r/a.html'])
    expect(
      visibleFetchedEntries(pages, ready, 'https://ci.example.com/r/b.html', true).map(
        (item) => item.filename,
      ),
    ).toEqual(['a.html', 'b.html'])
    expect(visibleFetchedEntries(pages, ready, undefined, false)).toEqual(pages)
  })
})
