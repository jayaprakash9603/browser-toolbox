/** Browser reload keys that would otherwise refresh the host tab. */
export function isReloadHotkey(event: KeyboardEvent): boolean {
  if (event.key === 'F5') return true
  return (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'r'
}

export function consumeReloadHotkey(event: KeyboardEvent): boolean {
  if (!isReloadHotkey(event)) return false
  event.preventDefault()
  event.stopImmediatePropagation()
  return true
}

export function reloadDeviceIframes(root: ParentNode | null | undefined): void {
  if (!root) return
  for (const frame of root.querySelectorAll('iframe')) {
    try {
      frame.contentWindow?.location.reload()
    } catch {
      const src = frame.getAttribute('src')
      if (src) frame.setAttribute('src', src)
    }
  }
}
