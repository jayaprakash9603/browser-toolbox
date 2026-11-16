const HOST_CLASS = 'one-panel-draw-toolbar-end'
const HIT_CLASS = 'one-panel-draw-recorder-hit'
const GRIP_CLASS = 'one-panel-draw-toolbar-grip'
const POS_KEY = 'one-panel-draw-toolbar-pos'
const COLLAPSED_KEY = 'one-panel-draw-toolbar-collapsed'

export type ToolbarIslandPos = { left: number; top: number }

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

export function findToolbarIsland(root: ParentNode = document): HTMLElement | null {
  const row = findToolbarToolsRow(root)
  if (!row) return null
  const island = row.closest('.App-toolbar')
  return island instanceof HTMLElement ? island : null
}

export function ensureToolbarGripMount(root: ParentNode = document): HTMLElement | null {
  const row = findToolbarToolsRow(root)
  if (!row) return null
  const existing = row.querySelector(`.${GRIP_CLASS}`)
  if (existing instanceof HTMLElement) return existing
  const grip = (root instanceof Document ? root : row.ownerDocument).createElement('div')
  grip.className = GRIP_CLASS
  grip.setAttribute('data-one-panel', 'toolbar-grip')
  row.insertBefore(grip, row.firstChild)
  return grip
}

export function removeToolbarGripMount(root: ParentNode = document): void {
  root.querySelectorAll(`.${GRIP_CLASS}`).forEach((node) => node.remove())
}

const TOOLBAR_ISLAND_STYLE_PROPS = [
  'position',
  'left',
  'top',
  'right',
  'bottom',
  'transform',
  'margin',
  'z-index',
] as const

export function clearToolbarIslandPosition(root: ParentNode = document): void {
  const island = findToolbarIsland(root)
  if (!island) return
  island.removeAttribute('data-one-panel-toolbar-island')
  for (const prop of TOOLBAR_ISLAND_STYLE_PROPS) island.style.removeProperty(prop)
}

export function restoreToolbarIslandLayout(root: ParentNode = document): void {
  clearToolbarIslandPosition(root)
  removeToolbarGripMount(root)
}

export function readToolbarIslandPos(): ToolbarIslandPos | null {
  try {
    const raw = sessionStorage.getItem(POS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ToolbarIslandPos
    if (typeof parsed.left === 'number' && Number.isFinite(parsed.left) && typeof parsed.top === 'number' && Number.isFinite(parsed.top)) {
      return parsed
    }
  } catch {
    /* ignore */
  }
  return null
}

export function writeToolbarIslandPos(pos: ToolbarIslandPos): void {
  try {
    sessionStorage.setItem(POS_KEY, JSON.stringify(pos))
  } catch {
    /* ignore */
  }
}

export function readToolbarCollapsed(): boolean {
  try {
    return sessionStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

export function writeToolbarCollapsed(collapsed: boolean): void {
  try {
    sessionStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0')
  } catch {
    /* ignore */
  }
}

export function clampToolbarIslandPos(island: HTMLElement, left: number, top: number): ToolbarIslandPos {
  const width = island.offsetWidth || 240
  const height = island.offsetHeight || 48
  const pad = 8
  return {
    left: Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - width - pad)),
    top: Math.min(Math.max(pad, top), Math.max(pad, window.innerHeight - height - pad)),
  }
}

export function applyToolbarIslandPosition(island: HTMLElement, pos: ToolbarIslandPos): void {
  const next = clampToolbarIslandPos(island, pos.left, pos.top)
  island.setAttribute('data-one-panel-toolbar-island', '')
  island.style.position = 'fixed'
  island.style.left = `${next.left}px`
  island.style.top = `${next.top}px`
  island.style.right = 'auto'
  island.style.bottom = 'auto'
  island.style.transform = 'none'
  island.style.margin = '0'
  island.style.zIndex = '20'
}

export function attachToolbarDrag(handle: HTMLElement, island: HTMLElement): () => void {
  let drag: { dx: number; dy: number; pointerId: number; moved: boolean } | null = null

  const onDown = (event: PointerEvent) => {
    if (event.button) return
    event.preventDefault()
    event.stopPropagation()
    const rect = island.getBoundingClientRect()
    applyToolbarIslandPosition(island, { left: rect.left, top: rect.top })
    drag = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      pointerId: event.pointerId,
      moved: false,
    }
    handle.classList.add('is-dragging')
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      /* best-effort */
    }
  }

  const onMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return
    event.preventDefault()
    drag.moved = true
    const next = clampToolbarIslandPos(island, event.clientX - drag.dx, event.clientY - drag.dy)
    applyToolbarIslandPosition(island, next)
  }

  const onUp = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return
    const moved = drag.moved
    drag = null
    handle.classList.remove('is-dragging')
    try {
      handle.releasePointerCapture(event.pointerId)
    } catch {
      /* best-effort */
    }
    if (!moved) return
    const rect = island.getBoundingClientRect()
    writeToolbarIslandPos({ left: rect.left, top: rect.top })
  }

  handle.addEventListener('pointerdown', onDown)
  handle.addEventListener('pointermove', onMove)
  handle.addEventListener('pointerup', onUp)
  handle.addEventListener('pointercancel', onUp)
  return () => {
    handle.removeEventListener('pointerdown', onDown)
    handle.removeEventListener('pointermove', onMove)
    handle.removeEventListener('pointerup', onUp)
    handle.removeEventListener('pointercancel', onUp)
  }
}
