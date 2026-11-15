import { describe, expect, it } from 'vitest'

import { cropSourceRect, insetCrop, normalizeCrop } from '@/core/recorder/crop'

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

  it('insets recorded pixels so the dashed guide stays outside the file', () => {
    const visual = { x: 0.2, y: 0.2, width: 0.4, height: 0.4 }
    const inset = insetCrop(visual, 1000, 1000, 16)
    expect(inset.x).toBeGreaterThan(visual.x)
    expect(inset.y).toBeGreaterThan(visual.y)
    expect(inset.x + inset.width).toBeLessThan(visual.x + visual.width)
    expect(inset.y + inset.height).toBeLessThan(visual.y + visual.height)
    const inner = cropSourceRect(visual, 1000, 1000, true)
    const outer = cropSourceRect(visual, 1000, 1000, false)
    expect(inner.sx).toBeGreaterThan(outer.sx)
    expect(inner.sy).toBeGreaterThan(outer.sy)
    expect(inner.sx + inner.sw).toBeLessThan(outer.sx + outer.sw)
    expect(inner.sy + inner.sh).toBeLessThan(outer.sy + outer.sh)
  })

  it('maps CSS viewport crops through devicePixelRatio instead of stretching to the video frame', () => {
    const crop = {
      x: 0.1,
      y: 0.13,
      width: 0.8,
      height: 0.73,
      viewportWidth: 1280,
      viewportHeight: 665,
      devicePixelRatio: 1.5,
    }
    const rect = cropSourceRect(crop, 1920, 1200, false)
    const offsetY = (1200 - 665 * 1.5) / 2
    expect(rect.sy).toBe(Math.round(offsetY + 0.13 * 665 * 1.5))
    expect(rect.sh).toBe(Math.round(0.73 * 665 * 1.5))
    expect(rect.sy).toBeGreaterThan(Math.round(0.13 * 665 * 1.5))
    expect(rect.sy + rect.sh).toBeLessThanOrEqual(1200)
  })
})
