import { describe, expect, it } from 'vitest'

import { cropSourceRect, normalizeCrop } from '@/core/recorder/crop'

describe('recorder region crop', () => {
  it('keeps a dragged box inside the viewport', () => {
    expect(normalizeCrop({ x: -0.2, y: 0.9, width: 0.5, height: 0.5 })).toEqual({
      x: 0,
      y: 0.5,
      width: 0.5,
      height: 0.5,
    })
  })

  it('maps normalized crops onto actual video pixels', () => {
    expect(cropSourceRect({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 }, 1920, 1080)).toEqual({
      sx: 480,
      sy: 270,
      sw: 960,
      sh: 540,
    })
  })

  it('never samples outside the video frame', () => {
    const rect = cropSourceRect({ x: 0.95, y: 0.95, width: 0.2, height: 0.2 }, 800, 600)
    expect(rect.sx + rect.sw).toBeLessThanOrEqual(800)
    expect(rect.sy + rect.sh).toBeLessThanOrEqual(600)
    expect(rect.sw).toBeGreaterThan(0)
    expect(rect.sh).toBeGreaterThan(0)
  })
})
