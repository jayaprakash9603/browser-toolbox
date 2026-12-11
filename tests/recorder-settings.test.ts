import { describe, expect, it } from 'vitest'

import { overlayPrefsFromSettings, mergeRecorderSettings, videoConstraints } from '@/core/recorder/settings'

describe('recorder settings', () => {
  it('fills new toolbar fields on top of stored v1 settings', () => {
    const merged = mergeRecorderSettings({
      enabled: true,
      mic: true,
      tabAudio: false,
      countdown: false,
      quality: '720p',
    })
    expect(merged.floatingToolbar).toBe(true)
    expect(merged.fps).toBe(30)
    expect(merged.format).toBe('webm')
    expect(merged.quality).toBe('720p')
    expect(merged.toolbar.showAnnotations).toBe(true)
    expect(merged.annotation.color).toBe('#ef4444')
  })

  it('keeps a saved floating toolbar preference', () => {
    const merged = mergeRecorderSettings({ floatingToolbar: false, toolbar: { compact: true } as never })
    expect(merged.floatingToolbar).toBe(false)
    expect(merged.toolbar.compact).toBe(true)
    expect(merged.toolbar.showCursorTools).toBe(true)
  })

  it('ignores a completion notification saved under the old default', () => {
    expect(mergeRecorderSettings({ completionNotification: true }).completionNotification).toBe(false)
    expect(mergeRecorderSettings({ settingsVersion: 1, completionNotification: true }).completionNotification).toBe(false)
  })

  it('keeps a completion notification the user turned on', () => {
    const merged = mergeRecorderSettings({ settingsVersion: 2, completionNotification: true })
    expect(merged.completionNotification).toBe(true)
    expect(merged.settingsVersion).toBe(2)
  })

  it('maps quality to capture constraints without inventing a size for source', () => {
    expect(videoConstraints('1080p')).toEqual({ width: 1920, height: 1080 })
    expect(videoConstraints('source')).toEqual({})
  })

  it('builds overlay prefs from settings', () => {
    const prefs = overlayPrefsFromSettings(mergeRecorderSettings({ showTimer: false }), 'tab')
    expect(prefs.showTimer).toBe(false)
    expect(prefs.source).toBe('tab')
    expect(prefs.mic).toBe(false)
  })
})
