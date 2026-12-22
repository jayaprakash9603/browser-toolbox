import { describe, expect, it } from 'vitest'

import { detectTechnologies } from '@/core/engines/techStack/detect'
import type { PageSignals } from '@/core/engines/techStack/types'
import { documentKeyForTab } from '@/features/tech-stack/scanTarget'

function baseSignals(partial: Partial<PageSignals> = {}): PageSignals {
  return {
    url: 'https://example.com/',
    scripts: [],
    resources: [],
    inlineScripts: '',
    meta: {},
    headers: {},
    cookies: [],
    jsValues: {},
    domMatches: [],
    html: '',
    xhrHosts: [],
    htmlComments: '',
    ...partial,
  }
}

describe('tech stack scan lifecycle', () => {
  it('treats hash-only navigations as the same document key', () => {
    const first = documentKeyForTab({ id: 1, url: 'https://example.com/app' } as chrome.tabs.Tab)
    const second = documentKeyForTab({ id: 1, url: 'https://example.com/app#panel' } as chrome.tabs.Tab)
    expect(first).toBe(second)
  })

  it('changes document key when the tab or pathname changes', () => {
    const tab = documentKeyForTab({ id: 1, url: 'https://example.com/a' } as chrome.tabs.Tab)
    const otherTab = documentKeyForTab({ id: 2, url: 'https://example.com/a' } as chrome.tabs.Tab)
    const otherPath = documentKeyForTab({ id: 1, url: 'https://example.com/b' } as chrome.tabs.Tab)
    expect(tab).not.toBe(otherTab)
    expect(tab).not.toBe(otherPath)
  })

  it('does not duplicate evidence when several patterns hit the same channel', () => {
    const hits = detectTechnologies(
      baseSignals({
        jsValues: { 'React.version': '18.2.0' },
        scripts: ['https://unpkg.com/react@18.2.0/umd/react.production.min.js'],
      }),
    )
    const react = hits.find((hit) => hit.name === 'React')
    expect(react?.evidenceItems.filter((item) => item.type === 'js')).toHaveLength(1)
    expect(react?.evidenceItems.filter((item) => item.type === 'url')).toHaveLength(1)
  })
})