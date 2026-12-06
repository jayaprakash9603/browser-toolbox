import type { LinkPreviewPosition } from './types'

export interface Box {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface Viewport {
  width: number
  height: number
}

export interface Placement {
  side: Exclude<LinkPreviewPosition, 'auto'>
  left: number
  top: number
  /** Viewport-fitted maximum height; the card scrolls internally when content is taller. */
  maxHeight: number
  maxWidth: number
}

export const PLACEMENT_GAP = 8
export const PLACEMENT_MARGIN = 8

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(max, Math.max(min, value))
}

/**
 * Picks the side with room for the card (in the preferred order when `position` is `auto`),
 * then places the card next to the anchor and clamps it inside the viewport.
 * Pure so it can be unit-tested without a DOM.
 */
export function computePlacement(
  anchor: Box,
  card: { width: number; height: number },
  viewport: Viewport,
  position: LinkPreviewPosition = 'auto',
): Placement {
  const need = {
    vertical: card.height + PLACEMENT_GAP + PLACEMENT_MARGIN,
    horizontal: card.width + PLACEMENT_GAP + PLACEMENT_MARGIN,
  }
  const space = {
    below: viewport.height - anchor.bottom,
    above: anchor.top,
    right: viewport.width - anchor.right,
    left: anchor.left,
  }

  let side: Placement['side']
  if (position !== 'auto') {
    side = position
  } else {
    const order: Placement['side'][] = ['below', 'above', 'right', 'left']
    const fits = (s: Placement['side']) =>
      s === 'below' || s === 'above' ? space[s] >= need.vertical : space[s] >= need.horizontal
    side =
      order.find(fits) ??
      order.reduce((best, s) => (space[s] > space[best] ? s : best), 'below' as Placement['side'])
  }

  let left: number
  let top: number
  const maxWidth = Math.max(0, viewport.width - PLACEMENT_MARGIN * 2)
  const maxHeight = Math.max(0, viewport.height - PLACEMENT_MARGIN * 2)

  if (side === 'below' || side === 'above') {
    left = clamp(anchor.left, PLACEMENT_MARGIN, viewport.width - card.width - PLACEMENT_MARGIN)
    top =
      side === 'below' ? anchor.bottom + PLACEMENT_GAP : anchor.top - card.height - PLACEMENT_GAP
  } else {
    top = clamp(anchor.top, PLACEMENT_MARGIN, viewport.height - card.height - PLACEMENT_MARGIN)
    left =
      side === 'right' ? anchor.right + PLACEMENT_GAP : anchor.left - card.width - PLACEMENT_GAP
  }

  left = clamp(left, PLACEMENT_MARGIN, viewport.width - card.width - PLACEMENT_MARGIN)
  top = clamp(top, PLACEMENT_MARGIN, viewport.height - card.height - PLACEMENT_MARGIN)

  return { side, left, top, maxHeight, maxWidth }
}

/** Whether a rect still intersects the viewport; used to close a transient card whose link scrolled away. */
export function isBoxVisible(box: Box, viewport: Viewport): boolean {
  return box.bottom > 0 && box.right > 0 && box.top < viewport.height && box.left < viewport.width
}
