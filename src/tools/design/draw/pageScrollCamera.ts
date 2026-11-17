export type PageScrollOffset = { left: number; top: number }

export type ExcalidrawCamera = { scrollX: number; scrollY: number }

export function shouldPinDrawingsToPage(recording: boolean, seeThrough: boolean): boolean {
  return recording && seeThrough
}

export function pageScrollToExcalidrawCamera(scroll: PageScrollOffset): ExcalidrawCamera {
  return { scrollX: -scroll.left, scrollY: -scroll.top }
}

export function camerasMatchPageScroll(
  camera: ExcalidrawCamera,
  scroll: PageScrollOffset,
  epsilon = 0.5,
): boolean {
  const want = pageScrollToExcalidrawCamera(scroll)
  return Math.abs(camera.scrollX - want.scrollX) <= epsilon && Math.abs(camera.scrollY - want.scrollY) <= epsilon
}

export function normalizeWheelDelta(delta: number, deltaMode: number, pageSize: number): number {
  if (deltaMode === 1) return delta * 16
  if (deltaMode === 2) return delta * pageSize
  return delta
}

export function isPagePinWheelTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], button, .Dialog, .context-menu, .dropdown-menu, .App-menu_top, .App-toolbar, .sidebar, .library-menu, .layer-ui__wrapper__footer-right, .one-panel-draw-toolbar-end, .one-panel-draw-toolbar-grip, .one-panel-draw-overlay-menu, .one-panel-draw-rec-flyout, .one-panel-draw-rec-note',
    )
  ) {
    return false
  }
  return Boolean(target.closest('canvas, .excalidraw__canvas, .canvas-container, .excalidraw'))
}
