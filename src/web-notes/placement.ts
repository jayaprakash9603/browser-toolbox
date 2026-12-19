export interface PlacementRect {
  left: number
  top: number
  width: number
  height: number
}

export interface PlacementSize {
  width: number
  height: number
}

export type PlacementSide = 'below' | 'above' | 'docked'

export interface FloatingPlacement {
  left: number
  top: number
  side: PlacementSide
}

export interface PlacementInput {
  anchor: PlacementRect
  size: PlacementSize
  viewport: PlacementSize
  rightInset: number
  gap: number
  margin: number
}

export const VIEWPORT_MARGIN = 8

function clampBetween(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

export function isPlacementRect(value: unknown): value is PlacementRect {
  if (!value || typeof value !== 'object') return false
  const rect = value as Record<string, unknown>
  return (
    typeof rect.left === 'number' &&
    typeof rect.top === 'number' &&
    typeof rect.width === 'number' &&
    typeof rect.height === 'number'
  )
}

export function isAnchorOutOfView(anchor: PlacementRect, viewport: PlacementSize): boolean {
  return (
    anchor.left + anchor.width < 0 ||
    anchor.top + anchor.height < 0 ||
    anchor.left > viewport.width ||
    anchor.top > viewport.height
  )
}

export function placeFloatingCard({ anchor, size, viewport, rightInset, gap, margin }: PlacementInput): FloatingPlacement {
  const maxLeft = viewport.width - rightInset - size.width
  const left = clampBetween(anchor.left, margin, maxLeft)
  const maxTop = viewport.height - size.height - margin
  const clampedTop = (top: number) => clampBetween(top, margin, maxTop)

  if (isAnchorOutOfView(anchor, viewport)) {
    return { left, top: clampedTop(maxTop), side: 'docked' }
  }

  const belowTop = anchor.top + anchor.height + gap
  const aboveTop = anchor.top - gap - size.height

  if (belowTop <= maxTop) return { left, top: belowTop, side: 'below' }
  if (aboveTop >= margin) return { left, top: aboveTop, side: 'above' }

  const spaceBelow = viewport.height - (anchor.top + anchor.height)
  const spaceAbove = anchor.top
  if (spaceBelow >= spaceAbove) return { left, top: clampedTop(belowTop), side: 'below' }
  return { left, top: clampedTop(aboveTop), side: 'above' }
}

export function samePlacement(a: FloatingPlacement, b: FloatingPlacement): boolean {
  return a.left === b.left && a.top === b.top && a.side === b.side
}
