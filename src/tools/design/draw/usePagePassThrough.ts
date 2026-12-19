import { useEffect } from 'react'

import { ensureOverlayToolbarMount, findToolbarIsland } from './overlayToolbarMount'
import { postToPageDrawHost } from './pageDrawHost'

interface ScreenRect {
  left: number
  top: number
  width: number
  height: number
}

function rectOf(element: Element | null | undefined): ScreenRect[] {
  if (!element) return []
  const box = element.getBoundingClientRect()
  if (box.width === 0 && box.height === 0) return []
  return [{ left: box.left, top: box.top, width: box.width, height: box.height }]
}

function toolbarRowRect(): ScreenRect[] {
  const row = ensureOverlayToolbarMount()?.parentElement
  return [...rectOf(row), ...rectOf(findToolbarIsland())]
}

function pointInside(x: number, y: number, rects: ScreenRect[]): boolean {
  return rects.some((rect) => x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height)
}

export function usePagePassThrough(active: boolean): void {
  useEffect(() => {
    if (!active) {
      postToPageDrawHost('passThrough', { on: false })
      return
    }
    let hovering = false
    const reportRects = () => postToPageDrawHost('toolbarRects', { rects: toolbarRowRect() })
    const onPointerMove = (event: PointerEvent) => {
      const inside = pointInside(event.clientX, event.clientY, toolbarRowRect())
      if (inside === hovering) return
      hovering = inside
      postToPageDrawHost('toolbarHover', { on: inside })
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(reportRects) : null
    const observed = [ensureOverlayToolbarMount()?.parentElement, findToolbarIsland()]
    for (const element of observed) {
      if (element) observer?.observe(element)
    }
    window.addEventListener('resize', reportRects)
    window.addEventListener('pointermove', onPointerMove, true)
    postToPageDrawHost('passThrough', { on: true })
    reportRects()
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', reportRects)
      window.removeEventListener('pointermove', onPointerMove, true)
      if (hovering) postToPageDrawHost('toolbarHover', { on: false })
      postToPageDrawHost('passThrough', { on: false })
    }
  }, [active])
}
