const HOST_CLASS = 'one-panel-draw-toolbar-end'
const HIT_CLASS = 'one-panel-draw-recorder-hit'

export function findToolbarToolsRow(root: ParentNode = document): HTMLElement | null {
  const extra = root.querySelector('.App-toolbar__extra-tools-trigger')
  const eraser = root.querySelector('[data-testid="toolbar-eraser"]')
  const from = extra instanceof HTMLElement ? extra : eraser instanceof HTMLElement ? eraser : null
  if (!from) return null
  const row = from.closest('.Stack_horizontal') ?? from.parentElement
  return row instanceof HTMLElement ? row : null
}

export function ensureOverlayToolbarMount(root: ParentNode = document): HTMLElement | null {
  const row = findToolbarToolsRow(root)
  if (!row) return null
  const existing = row.querySelector(`.${HOST_CLASS}`)
  if (existing instanceof HTMLElement) return existing
  root.querySelectorAll(`.${HOST_CLASS}`).forEach((node) => node.remove())
  const host = (root instanceof Document ? root : row.ownerDocument).createElement('div')
  host.className = HOST_CLASS
  host.setAttribute('data-one-panel', 'overlay-toolbar')
  row.append(host)
  return host
}

export function ensureRecorderHitMount(root: ParentNode = document): HTMLElement | null {
  const board = root.querySelector('.excalidraw')
  if (!(board instanceof HTMLElement)) return null
  const existing = board.querySelector(`.${HIT_CLASS}`)
  if (existing instanceof HTMLElement) return existing
  const hit = (root instanceof Document ? root : board.ownerDocument).createElement('div')
  hit.className = HIT_CLASS
  hit.setAttribute('data-one-panel', 'recorder-hit')
  board.append(hit)
  return hit
}

export function removeRecorderHitMount(root: ParentNode = document): void {
  root.querySelectorAll(`.${HIT_CLASS}`).forEach((node) => node.remove())
}
