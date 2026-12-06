import { describe, expect, it } from 'vitest'

import {
  computePlacement,
  isBoxVisible,
  PLACEMENT_MARGIN,
  type Box,
} from '@/core/link-preview/placement'

const VIEW = { width: 1200, height: 800 }
const CARD = { width: 380, height: 280 }

function box(top: number, left: number, width = 120, height = 20): Box {
  return { top, left, width, height, right: left + width, bottom: top + height }
}

function fitsViewport(p: { left: number; top: number }) {
  expect(p.left).toBeGreaterThanOrEqual(PLACEMENT_MARGIN)
  expect(p.top).toBeGreaterThanOrEqual(PLACEMENT_MARGIN)
  expect(p.left + CARD.width).toBeLessThanOrEqual(VIEW.width - PLACEMENT_MARGIN)
  expect(p.top + CARD.height).toBeLessThanOrEqual(VIEW.height - PLACEMENT_MARGIN)
}

describe('computePlacement', () => {
  it('prefers below when the link has room underneath', () => {
    const p = computePlacement(box(100, 200), CARD, VIEW, 'auto')
    expect(p.side).toBe('below')
    expect(p.top).toBeGreaterThan(120)
    fitsViewport(p)
  })

  it('flips above near the bottom edge', () => {
    const p = computePlacement(box(760, 200), CARD, VIEW, 'auto')
    expect(p.side).toBe('above')
    expect(p.top + CARD.height).toBeLessThanOrEqual(760)
    fitsViewport(p)
  })

  it('never overflows the viewport for links at the right and left edges', () => {
    fitsViewport(computePlacement(box(100, 1150), CARD, VIEW, 'auto'))
    fitsViewport(computePlacement(box(100, 0), CARD, VIEW, 'auto'))
  })

  it('honours an explicit side even when it does not fit, then clamps into view', () => {
    const p = computePlacement(box(100, 200), CARD, VIEW, 'left')
    expect(p.side).toBe('left')
    fitsViewport(p)
  })

  it('caps the card height to the viewport on very small windows', () => {
    const p = computePlacement(box(10, 10), CARD, { width: 300, height: 260 }, 'auto')
    expect(p.maxHeight).toBe(260 - PLACEMENT_MARGIN * 2)
  })

  it('reports visibility for scrolled-away anchors', () => {
    expect(isBoxVisible(box(-100, 10), VIEW)).toBe(false)
    expect(isBoxVisible(box(100, 10), VIEW)).toBe(true)
  })
})
