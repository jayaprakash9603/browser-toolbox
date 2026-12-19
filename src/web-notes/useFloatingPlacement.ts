import { useLayoutEffect, useState, type RefObject } from 'react'

import {
  placeFloatingCard,
  samePlacement,
  VIEWPORT_MARGIN,
  type FloatingPlacement,
  type PlacementRect,
} from './placement'

interface FloatingPlacementOptions {
  anchor: PlacementRect | null
  cardRef: RefObject<HTMLElement | null>
  rightInset: number
  gap: number
}

export function useFloatingPlacement({ anchor, cardRef, rightInset, gap }: FloatingPlacementOptions): FloatingPlacement | null {
  const [placement, setPlacement] = useState<FloatingPlacement | null>(null)

  useLayoutEffect(() => {
    if (!anchor) return
    const update = () => {
      const card = cardRef.current
      if (!card) return
      const next = placeFloatingCard({
        anchor,
        size: { width: card.offsetWidth, height: card.offsetHeight },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        rightInset,
        gap,
        margin: VIEWPORT_MARGIN,
      })
      setPlacement((current) => (current && samePlacement(current, next) ? current : next))
    }
    update()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    if (cardRef.current) observer?.observe(cardRef.current)
    window.addEventListener('resize', update)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [anchor, cardRef, gap, rightInset])

  return anchor ? placement : null
}
