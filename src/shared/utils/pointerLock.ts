/** Radix modal layers set `pointer-events: none` on `document.body`. */
export function releaseBodyPointerLock(): void {
  if (typeof document === 'undefined') return
  const body = document.body
  if (body.style.pointerEvents === 'none') {
    body.style.removeProperty('pointer-events')
  }
}

/** Wait for a closing dropdown/dialog layer to unmount before clearing a leftover lock. */
export function afterModalClose(): void {
  const release = () => releaseBodyPointerLock()
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(release))
    return
  }
  window.setTimeout(release, 0)
}

export function chainOpenChange(
  onOpenChange?: (open: boolean) => void,
): (open: boolean) => void {
  return (open) => {
    onOpenChange?.(open)
    if (!open) afterModalClose()
  }
}

/** Open the next overlay after the menu has started closing. */
export function deferAfterMenu(fn: () => void): void {
  window.setTimeout(fn, 0)
}
