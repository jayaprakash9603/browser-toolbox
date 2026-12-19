import { describe, expect, it } from 'vitest'

import {
  isAnchorOutOfView,
  isPlacementRect,
  placeFloatingCard,
  samePlacement,
  type PlacementInput,
} from '@/web-notes/placement'

const VIEWPORT = { width: 1280, height: 800 }

function input(overrides: Partial<PlacementInput> = {}): PlacementInput {
  return {
    anchor: { left: 200, top: 300, width: 120, height: 20 },
    size: { width: 290, height: 300 },
    viewport: VIEWPORT,
    rightInset: 12,
    gap: 8,
    margin: 8,
    ...overrides,
  }
}

describe('placeFloatingCard', () => {
  it('places the card below the anchor when there is room', () => {
    expect(placeFloatingCard(input())).toEqual({ left: 200, top: 328, side: 'below' })
  })

  it('flips above the anchor when the card would run off the bottom', () => {
    const placement = placeFloatingCard(
      input({ anchor: { left: 200, top: 700, width: 120, height: 20 } }),
    )
    expect(placement).toEqual({ left: 200, top: 392, side: 'above' })
  })

  it('keeps the card on screen when the anchor is near the bottom and the card is taller than the space above', () => {
    const placement = placeFloatingCard(
      input({
        anchor: { left: 200, top: 120, width: 120, height: 20 },
        size: { width: 290, height: 560 },
        viewport: { width: 1280, height: 600 },
      }),
    )
    expect(placement.side).toBe('below')
    expect(placement.top + 560).toBeLessThanOrEqual(600 - 8)
    expect(placement.top).toBeGreaterThanOrEqual(8)
  })

  it('clamps to the right edge while respecting the sidebar inset', () => {
    const placement = placeFloatingCard(
      input({ anchor: { left: 1200, top: 300, width: 60, height: 20 }, rightInset: 292 }),
    )
    expect(placement.left).toBe(1280 - 292 - 290)
  })

  it('clamps to the left margin when the anchor starts off the left edge', () => {
    const placement = placeFloatingCard(input({ anchor: { left: -40, top: 300, width: 60, height: 20 } }))
    expect(placement.left).toBe(8)
  })

  it('docks the card when the anchor is entirely scrolled out of view', () => {
    const placement = placeFloatingCard(input({ anchor: { left: 200, top: -500, width: 120, height: 20 } }))
    expect(placement.side).toBe('docked')
    expect(placement.top).toBe(800 - 300 - 8)
  })

  it('docks when the anchor is below the viewport', () => {
    const placement = placeFloatingCard(input({ anchor: { left: 200, top: 2000, width: 120, height: 20 } }))
    expect(placement.side).toBe('docked')
  })

  it('stays inside a viewport narrower than the card', () => {
    const placement = placeFloatingCard(input({ viewport: { width: 200, height: 800 } }))
    expect(placement.left).toBe(8)
  })
})

describe('isAnchorOutOfView', () => {
  it('treats a zero-size anchor inside the viewport as visible', () => {
    expect(isAnchorOutOfView({ left: 10, top: 10, width: 0, height: 0 }, VIEWPORT)).toBe(false)
  })

  it('treats a partially visible anchor as visible', () => {
    expect(isAnchorOutOfView({ left: 10, top: -10, width: 40, height: 30 }, VIEWPORT)).toBe(false)
  })
})

describe('isPlacementRect', () => {
  it('accepts a complete rectangle and rejects partial objects', () => {
    expect(isPlacementRect({ left: 1, top: 2, width: 3, height: 4 })).toBe(true)
    expect(isPlacementRect({ left: 1, top: 2 })).toBe(false)
    expect(isPlacementRect(null)).toBe(false)
  })
})

describe('samePlacement', () => {
  it('compares position and side', () => {
    expect(samePlacement({ left: 1, top: 2, side: 'below' }, { left: 1, top: 2, side: 'below' })).toBe(true)
    expect(samePlacement({ left: 1, top: 2, side: 'below' }, { left: 1, top: 2, side: 'above' })).toBe(false)
  })
})
