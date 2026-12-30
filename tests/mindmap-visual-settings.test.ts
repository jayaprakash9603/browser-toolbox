import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VISUAL_SETTINGS,
  VISUAL_SETTINGS_KEY,
  loadVisualSettings,
  parseVisualSettings,
  saveVisualSettings,
} from '@/tools/productivity/mind-map/visualSettings'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size
    },
  } as Storage
}

describe('mind map visual settings', () => {
  it('falls back to defaults for unknown values', () => {
    expect(parseVisualSettings({ background: 'neon', motion: 'loud' })).toEqual(
      DEFAULT_VISUAL_SETTINGS,
    )
    expect(parseVisualSettings(null)).toEqual(DEFAULT_VISUAL_SETTINGS)
    expect(parseVisualSettings('text')).toEqual(DEFAULT_VISUAL_SETTINGS)
  })

  it('keeps valid values and ignores the rest', () => {
    expect(parseVisualSettings({ background: 'grid', motion: 'off' })).toEqual({
      background: 'grid',
      motion: 'off',
    })
    expect(parseVisualSettings({ background: 'minimal' })).toEqual({
      background: 'minimal',
      motion: DEFAULT_VISUAL_SETTINGS.motion,
    })
  })

  it('round-trips through storage', () => {
    const storage = memoryStorage()
    saveVisualSettings({ background: 'minimal', motion: 'minimal' }, storage)
    expect(loadVisualSettings(storage)).toEqual({ background: 'minimal', motion: 'minimal' })
  })

  it('recovers from corrupt stored JSON', () => {
    const storage = memoryStorage({ [VISUAL_SETTINGS_KEY]: '{not json' })
    expect(loadVisualSettings(storage)).toEqual(DEFAULT_VISUAL_SETTINGS)
  })

  it('works without storage', () => {
    expect(loadVisualSettings(undefined)).toEqual(DEFAULT_VISUAL_SETTINGS)
    expect(() => saveVisualSettings(DEFAULT_VISUAL_SETTINGS, undefined)).not.toThrow()
  })
})
