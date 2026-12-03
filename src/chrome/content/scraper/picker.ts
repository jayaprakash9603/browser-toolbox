import { SCRAPER_PICK_KEY, buildPickResult, type ScraperPickMode, type ScraperPickResult } from '@/core/scraper'

import { clearHighlights, highlightRows } from './session'
import { claimOverlayOwner, releaseOverlayOwner } from '../overlay/overlayCoordinator'

const OVERLAY_ID = 'toolbox-scraper-picker-overlay'
const LABEL_ID = 'toolbox-scraper-picker-label'
const CONFIRM_ID = 'toolbox-scraper-picker-confirm'
const OWNER_ID = 'scraper-picker'

let active = false
let confirming = false
let mode: ScraperPickMode = 'row'
let rowSelectorContext: string | undefined
let overlay: HTMLDivElement | null = null
let label: HTMLDivElement | null = null
let confirmBar: HTMLDivElement | null = null
let hovered: Element | null = null
let pending: ScraperPickResult | null = null
let moveFrame = 0
let pendingMove: MouseEvent | null = null

function ensureOverlay(): void {
  if (overlay) return
  overlay = document.createElement('div')
  overlay.id = OVERLAY_ID
  Object.assign(overlay.style, {
    position: 'fixed',
    zIndex: '2147483646',
    pointerEvents: 'none',
    border: '2px solid #f59e0b',
    background: 'rgba(245, 158, 11, 0.15)',
    borderRadius: '2px',
    display: 'none',
  })
  label = document.createElement('div')
  label.id = LABEL_ID
  Object.assign(label.style, {
    position: 'fixed',
    zIndex: '2147483647',
    pointerEvents: 'none',
    background: '#78350f',
    color: '#fff',
    font: '11px/1.4 monospace',
    padding: '2px 6px',
    borderRadius: '3px',
    display: 'none',
  })
  document.documentElement.append(overlay, label)
}

function removeConfirmBar(): void {
  confirmBar?.remove()
  confirmBar = null
}

function teardown(clearPageHighlights = true): void {
  active = false
  confirming = false
  pending = null
  pendingMove = null
  if (moveFrame) cancelAnimationFrame(moveFrame)
  moveFrame = 0
  document.removeEventListener('mousemove', onMouseMove, true)
  document.removeEventListener('click', onClick, true)
  document.removeEventListener('keydown', onKeyDown, true)
  document.body.style.cursor = ''
  overlay?.remove()
  label?.remove()
  overlay = null
  label = null
  hovered = null
  removeConfirmBar()
  releaseOverlayOwner(OWNER_ID)
  if (clearPageHighlights) clearHighlights()
}

function highlight(element: Element): void {
  if (!overlay || !label) return
  hovered = element
  const rect = element.getBoundingClientRect()
  Object.assign(overlay.style, {
    display: 'block',
    top: `${rect.top}px`,
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  })
  label.textContent = `${mode}: ${element.tagName.toLowerCase()}`
  Object.assign(label.style, {
    display: 'block',
    top: `${Math.max(0, rect.top - 22)}px`,
    left: `${Math.max(0, rect.left)}px`,
  })
}

function updateFromMouseMove(event: MouseEvent): void {
  if (confirming) return
  const target = event.target
  if (!(target instanceof Element)) return
  if (target.id === OVERLAY_ID || target.id === LABEL_ID || target.closest(`#${CONFIRM_ID}`)) return
  highlight(target)
}

function onMouseMove(event: MouseEvent): void {
  pendingMove = event
  if (moveFrame) return
  moveFrame = requestAnimationFrame(() => {
    moveFrame = 0
    const pending = pendingMove
    pendingMove = null
    if (pending && active) updateFromMouseMove(pending)
  })
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  event.preventDefault()
  teardown(true)
}

async function persist(result: ScraperPickResult): Promise<void> {
  const area = chrome.storage.session ?? chrome.storage.local
  try {
    await area.set({ [SCRAPER_PICK_KEY]: result })
  } catch {
    /* */
  }
}

function acceptPending(): void {
  const result = pending
  if (!result) {
    teardown(true)
    return
  }
  teardown(false)
  void persist(result)
}

function showConfirm(result: ScraperPickResult): void {
  confirming = true
  pending = result
  document.removeEventListener('mousemove', onMouseMove, true)
  document.removeEventListener('click', onClick, true)
  document.body.style.cursor = ''
  if (overlay) overlay.style.display = 'none'
  if (label) label.style.display = 'none'

  if (result.mode === 'row' && result.rowSelector) highlightRows(result.rowSelector)
  else if (result.mode === 'column' && result.rowSelector) highlightRows(result.rowSelector)
  else if (result.mode === 'next') highlightRows(result.selector)

  removeConfirmBar()
  confirmBar = document.createElement('div')
  confirmBar.id = CONFIRM_ID
  Object.assign(confirmBar.style, {
    position: 'fixed',
    top: '12px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '2147483647',
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
    background: '#111827',
    color: '#fff',
    font: '12px/1.4 system-ui, sans-serif',
    padding: '8px 12px',
    borderRadius: '10px',
    boxShadow: '0 8px 24px rgba(0,0,0,.35)',
    pointerEvents: 'auto',
  })
  const count = result.matchCount ?? 1
  const noun = result.mode === 'row' ? 'row' : result.mode === 'column' ? 'column match' : 'next control'
  confirmBar.innerHTML = `<span>${count} ${noun}${count === 1 ? '' : 's'} selected</span>`
  const confirmBtn = document.createElement('button')
  confirmBtn.type = 'button'
  confirmBtn.textContent = 'Confirm'
  Object.assign(confirmBtn.style, {
    background: '#ea580c',
    color: '#fff',
    border: '0',
    borderRadius: '6px',
    padding: '4px 10px',
    cursor: 'pointer',
    fontWeight: '600',
  })
  confirmBtn.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    acceptPending()
  })
  const cancelBtn = document.createElement('button')
  cancelBtn.type = 'button'
  cancelBtn.textContent = 'Cancel'
  Object.assign(cancelBtn.style, {
    background: '#374151',
    color: '#fff',
    border: '0',
    borderRadius: '6px',
    padding: '4px 10px',
    cursor: 'pointer',
  })
  cancelBtn.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    teardown(true)
  })
  confirmBar.append(confirmBtn, cancelBtn)
  document.documentElement.append(confirmBar)
}

function onClick(event: MouseEvent): void {
  if (confirming) return
  const targetEl = event.target
  if (targetEl instanceof Element && targetEl.closest(`#${CONFIRM_ID}`)) return
  if (moveFrame) cancelAnimationFrame(moveFrame)
  moveFrame = 0
  pendingMove = null
  updateFromMouseMove(event)
  event.preventDefault()
  event.stopPropagation()
  const target = hovered
  if (!target) {
    teardown(true)
    return
  }
  const result = buildPickResult(mode, target, rowSelectorContext)
  showConfirm(result)
}

export function startScraperPick(pickMode: ScraperPickMode, contextRowSelector?: string): void {
  teardown(true)
  claimOverlayOwner(OWNER_ID, () => teardown(true))
  mode = pickMode
  rowSelectorContext = contextRowSelector
  active = true
  confirming = false
  ensureOverlay()
  document.addEventListener('mousemove', onMouseMove, true)
  document.addEventListener('click', onClick, true)
  document.addEventListener('keydown', onKeyDown, true)
  document.body.style.cursor = 'crosshair'
}

export function cancelScraperPick(): void {
  teardown(true)
}

export function isScraperPickActive(): boolean {
  return active || confirming
}

export function confirmScraperPick(): void {
  acceptPending()
}
