import { describe, expect, it } from 'vitest'

import { DEFAULT_LINK_PREVIEW_SETTINGS, LINK_PREVIEW_SIZE_PRESETS } from '@/core/link-preview/constants'
import { compactSizeFor } from '@/core/link-preview/sizing'
import { normalizeLinkPreviewSettings } from '@/core/link-preview/settings'

describe('link preview size', () => {
  it('uses the single chosen preset', () => {
    const settings = { ...DEFAULT_LINK_PREVIEW_SETTINGS, sizePreset: 'large' } as const
    expect(compactSizeFor(settings)).toEqual(LINK_PREVIEW_SIZE_PRESETS.large)
  })

  it('uses the custom width and height when Custom is chosen', () => {
    const settings = {
      ...DEFAULT_LINK_PREVIEW_SETTINGS,
      sizePreset: 'custom',
      width: 812,
      height: 611,
    } as const
    expect(compactSizeFor(settings)).toEqual({ width: 812, height: 611 })
  })

  it('falls back to the default preset when the saved one is unknown', () => {
    expect(normalizeLinkPreviewSettings({ sizePreset: 'huge' }).sizePreset).toBe(
      DEFAULT_LINK_PREVIEW_SETTINGS.sizePreset,
    )
  })
})
