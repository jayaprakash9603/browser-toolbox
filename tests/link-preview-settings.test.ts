import { describe, expect, it } from 'vitest'

import { DEFAULT_LINK_PREVIEW_SETTINGS } from '@/core/link-preview/constants'
import {
  appendHistoryEntry,
  isKindEnabled,
  normalizeLinkPreviewSettings,
  removeHistoryEntry,
  searchHistory,
} from '@/core/link-preview/settings'
import { matchesShortcut, parseShortcut } from '@/core/link-preview/shortcut'
import type { LinkPreviewHistoryEntry } from '@/core/link-preview/types'

describe('normalizeLinkPreviewSettings', () => {
  it('returns defaults for missing or garbage input', () => {
    expect(normalizeLinkPreviewSettings(undefined)).toEqual(DEFAULT_LINK_PREVIEW_SETTINGS)
    expect(normalizeLinkPreviewSettings('nope')).toEqual(DEFAULT_LINK_PREVIEW_SETTINGS)
  })

  it('clamps numeric ranges and rejects unknown enum values', () => {
    const s = normalizeLinkPreviewSettings({
      layoutVersion: 4,
      hoverDelayMs: 99999,
      closeDelayMs: -5,
      width: 10,
      height: 9999,
      position: 'diagonal',
      theme: 'neon',
      defaultMode: 'huge',
    })
    expect(s.hoverDelayMs).toBe(2000)
    expect(s.closeDelayMs).toBe(0)
    expect(s.width).toBe(360)
    expect(s.height).toBe(1000)
    expect(s.position).toBe('auto')
    expect(s.theme).toBe('system')
    expect(s.defaultMode).toBe('compact')
  })

  it('replaces sizes saved before layoutVersion 4 with the current defaults', () => {
    const old = normalizeLinkPreviewSettings({ width: 520, height: 380 })
    expect(old.width).toBe(720)
    expect(old.height).toBe(560)
    const earlier = normalizeLinkPreviewSettings({ width: 900, height: 700, layoutVersion: 3 })
    expect(earlier.width).toBe(720)
    const current = normalizeLinkPreviewSettings({ width: 600, height: 500, layoutVersion: 4 })
    expect(current.width).toBe(600)
    expect(current.height).toBe(500)
  })

  it('keeps the privacy default: history off and the feature off until enabled', () => {
    const s = normalizeLinkPreviewSettings({})
    expect(s.historyEnabled).toBe(false)
    expect(s.enabled).toBe(false)
  })

  it('falls back to the default shortcut when the stored one is invalid', () => {
    expect(normalizeLinkPreviewSettings({ keyboardShortcut: 'Alt+Enter+Q' }).keyboardShortcut).toBe(
      'Alt+L',
    )
    expect(
      normalizeLinkPreviewSettings({ keyboardShortcut: 'Alt+P', layoutVersion: 2 })
        .keyboardShortcut,
    ).toBe('Alt+L')
    expect(
      normalizeLinkPreviewSettings({ keyboardShortcut: 'Alt+P', layoutVersion: 3 })
        .keyboardShortcut,
    ).toBe('Alt+P')
    expect(
      normalizeLinkPreviewSettings({ keyboardShortcut: 'Ctrl+Shift+k' }).keyboardShortcut,
    ).toBe('Ctrl+Shift+k')
  })
})

describe('isKindEnabled', () => {
  it('maps each renderable kind to its content switch', () => {
    const s = normalizeLinkPreviewSettings({ contentPdf: false })
    expect(isKindEnabled(s, 'pdf')).toBe(false)
    expect(isKindEnabled(s, 'website')).toBe(true)
    expect(isKindEnabled(s, 'unsupported')).toBe(false)
  })
})

describe('shortcuts', () => {
  it('parses modifiers and a single key', () => {
    expect(parseShortcut('Alt+P')).toEqual({
      key: 'p',
      alt: true,
      ctrl: false,
      shift: false,
      meta: false,
    })
    expect(parseShortcut('Ctrl+Shift+k')).toMatchObject({ key: 'k', ctrl: true, shift: true })
    expect(parseShortcut('Alt+Enter')).toBeNull()
    expect(parseShortcut('')).toBeNull()
  })

  it('matches events exactly, including absent modifiers', () => {
    const base = { key: 'p', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }
    expect(matchesShortcut(base, 'Alt+P')).toBe(true)
    expect(matchesShortcut({ ...base, shiftKey: true }, 'Alt+P')).toBe(false)
    expect(matchesShortcut({ ...base, key: 'o' }, 'Alt+P')).toBe(false)
  })
})

describe('history helpers', () => {
  const entry = (url: string, title = url): LinkPreviewHistoryEntry => ({
    url,
    title,
    kind: 'website',
    at: 1,
  })

  it('dedupes by URL, keeps most recent first and caps the list', () => {
    let list: LinkPreviewHistoryEntry[] = []
    list = appendHistoryEntry(list, entry('https://a.test'))
    list = appendHistoryEntry(list, entry('https://b.test'))
    list = appendHistoryEntry(list, entry('https://a.test', 'again'))
    expect(list.map((item) => item.url)).toEqual(['https://a.test', 'https://b.test'])
    expect(list[0].title).toBe('again')
    for (let i = 0; i < 150; i++) list = appendHistoryEntry(list, entry(`https://x.test/${i}`))
    expect(list).toHaveLength(100)
  })

  it('removes single entries and searches by URL or title', () => {
    const list = [entry('https://docs.test/a', 'Guide'), entry('https://news.test/b', 'Daily')]
    expect(removeHistoryEntry(list, 'https://news.test/b')).toHaveLength(1)
    expect(searchHistory(list, 'guide').map((item) => item.url)).toEqual(['https://docs.test/a'])
    expect(searchHistory(list, '  ')).toHaveLength(2)
  })
})
