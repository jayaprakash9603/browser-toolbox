import {
  LINK_PREVIEW_HOST_ID,
  LINK_PREVIEW_MAX_PINNED,
  LINK_PREVIEW_Z_INDEX,
} from '@/core/link-preview/constants'
import { computePlacement, isBoxVisible, type Box } from '@/core/link-preview/placement'
import { isKindEnabled, recordLinkPreviewHistory } from '@/core/link-preview/settings'
import { matchesShortcut } from '@/core/link-preview/shortcut'
import type { LinkPreviewKind, LinkPreviewSettings, LinkTarget } from '@/core/link-preview/types'
import { classifyLinkTarget } from '@/core/link-preview/url'

import { PreviewMetadataCache } from './cache'
import { PreviewCard } from './cardFrame'

type OpenMode = 'hover' | 'click' | 'keyboard' | 'menu'
type AnchorElement = HTMLAnchorElement | SVGAElement

interface RuntimeState {
  settings: LinkPreviewSettings
  host: HTMLElement
  root: HTMLElement
  cleanups: Array<() => void>
  hoverAnchor: AnchorElement | null
  openTimer: ReturnType<typeof setTimeout> | null
  closeTimer: { card: PreviewCard; handle: ReturnType<typeof setTimeout> } | null
  /** The single unpinned card. Pinned cards live in `pinned`. */
  transient: PreviewCard | null
  transientSticky: boolean
  transientAnchor: Element | null
  pinned: PreviewCard[]
  lastContext: { x: number; y: number; anchor: AnchorElement | null } | null
  viewportFrame: number | null
  viewportCleanup: (() => void) | null
  cache: PreviewMetadataCache
}

let state: RuntimeState | null = null

function isOwnPath(path: EventTarget[]): boolean {
  return !!state && path.includes(state.host)
}

function findAnchor(path: EventTarget[]): AnchorElement | null {
  for (const node of path) {
    if (!(node instanceof Element)) continue
    if (node.getAttribute('aria-disabled') === 'true') return null
    if (node instanceof HTMLAnchorElement) return node.href ? node : null
    if (typeof SVGAElement !== 'undefined' && node instanceof SVGAElement) return node
  }
  return null
}

function anchorHref(anchor: AnchorElement): string | null {
  if (anchor instanceof HTMLAnchorElement) return anchor.href || null
  return anchor.getAttribute('href') ?? anchor.getAttribute('xlink:href')
}

function anchorLabel(anchor: AnchorElement): string {
  const text = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (text) return text
  const img = anchor.querySelector('img[alt]')
  return (
    img?.getAttribute('alt') ??
    anchor.getAttribute('aria-label') ??
    anchor.getAttribute('title') ??
    ''
  ).trim()
}

function targetForAnchor(anchor: AnchorElement, settings: LinkPreviewSettings): LinkTarget | null {
  const href = anchorHref(anchor)
  if (!href) return null
  return classifyLinkTarget(
    {
      href,
      type: anchor.getAttribute('type'),
      label: anchorLabel(anchor),
      download: anchor.hasAttribute('download'),
    },
    location.href,
    { autoDetect: settings.autoDetectContentType },
  )
}

function viewport(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight }
}

function resolveTheme(settings: LinkPreviewSettings): 'light' | 'dark' {
  if (settings.theme === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return settings.theme
}

function applyRootAttributes(): void {
  if (!state) return
  state.root.dataset.theme = resolveTheme(state.settings)
  state.root.dataset.animations = state.settings.animations ? 'on' : 'off'
}

function ensureHost(settings: LinkPreviewSettings): { host: HTMLElement; root: HTMLElement } {
  document.getElementById(LINK_PREVIEW_HOST_ID)?.remove()
  const host = document.createElement('div')
  host.id = LINK_PREVIEW_HOST_ID
  host.setAttribute('data-tbx-owner', 'link-preview')
  host.style.cssText = `position:fixed;top:0;left:0;width:0;height:0;margin:0;padding:0;border:0;z-index:${LINK_PREVIEW_Z_INDEX};pointer-events:none;`
  const shadow = host.attachShadow({ mode: 'open' })
  const root = document.createElement('div')
  root.className = 'tbx-lp-root'
  root.dataset.theme = resolveTheme(settings)
  root.dataset.animations = settings.animations ? 'on' : 'off'
  shadow.append(root)
  document.documentElement.append(host)
  return { host, root }
}

function boxFromRect(rect: DOMRect): Box {
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  }
}

function pointBox(x: number, y: number): Box {
  return { top: y, bottom: y, left: x, right: x, width: 0, height: 0 }
}

function clearOpenTimer(): void {
  if (state?.openTimer != null) clearTimeout(state.openTimer)
  if (state) state.openTimer = null
}

function clearCloseTimer(card?: PreviewCard): void {
  if (!state?.closeTimer) return
  if (card && state.closeTimer.card !== card) return
  clearTimeout(state.closeTimer.handle)
  state.closeTimer = null
}

/** The anchor box each card was placed against, so it can be re-clamped after a resize. */
const placedBoxes = new WeakMap<PreviewCard, Box>()

function placeCard(card: PreviewCard, box: Box): void {
  if (!state) return
  placedBoxes.set(card, box)
  const vp = viewport()
  card.place(computePlacement(box, card.size(vp), vp, state.settings.position), vp)
}

function destroyCard(card: PreviewCard): void {
  if (!state) return
  clearCloseTimer(card)
  if (state.transient === card) {
    state.transient = null
    state.transientSticky = false
    state.transientAnchor = null
    detachViewportListeners()
  }
  state.pinned = state.pinned.filter((item) => item !== card)
  card.destroy()
}

function destroyTransient(): void {
  if (state?.transient) destroyCard(state.transient)
}

function scheduleCardClose(card: PreviewCard): void {
  if (!state) return
  const s = state.settings
  if (!s.closeOnPointerLeave) return
  if (card.isPinned) {
    if (s.keepPinnedOpen) return
  } else if (card === state.transient && state.transientSticky) {
    return
  }
  clearCloseTimer()
  const handle = setTimeout(() => {
    if (state) state.closeTimer = null
    destroyCard(card)
  }, s.closeDelayMs)
  if (state) state.closeTimer = { card, handle }
}

function attachViewportListeners(): void {
  if (!state || state.viewportCleanup) return
  const onChange = () => {
    if (!state || state.viewportFrame != null) return
    state.viewportFrame = requestAnimationFrame(() => {
      if (!state) return
      state.viewportFrame = null
      const transient = state.transient
      const anchor = state.transientAnchor
      if (!transient || !anchor) return
      if (!anchor.isConnected) return destroyCard(transient)
      const box = boxFromRect(anchor.getBoundingClientRect())
      // A docked card stays on its edge whatever the link does; a floating one closes when its link leaves the screen.
      if (!transient.isDocked && !isBoxVisible(box, viewport())) return destroyCard(transient)
      placeCard(transient, box)
    })
  }
  window.addEventListener('scroll', onChange, { capture: true, passive: true })
  window.addEventListener('resize', onChange, { passive: true })
  state.viewportCleanup = () => {
    window.removeEventListener('scroll', onChange, { capture: true })
    window.removeEventListener('resize', onChange)
  }
}

function detachViewportListeners(): void {
  if (!state) return
  state.viewportCleanup?.()
  state.viewportCleanup = null
  if (state.viewportFrame != null) cancelAnimationFrame(state.viewportFrame)
  state.viewportFrame = null
}

function makeCard(target: LinkTarget, pinned: boolean, expanded: boolean): PreviewCard {
  if (!state) throw new Error('link preview is not running')
  const cached = state.cache.get(target.url)
  const effective = cached ? { ...target, label: target.label || cached.title } : target
  return new PreviewCard({
    target: effective,
    settings: state.settings,
    pageUrl: location.href,
    pinned,
    expanded,
    callbacks: {
      onClose: (item) => destroyCard(item),
      onPinToggle: (item) => togglePin(item),
      onPointerEnter: (item) => clearCloseTimer(item),
      onPointerLeave: (item) => scheduleCardClose(item),
      onShown: (_item, url, kind, title) => handleShown(url, kind, title),
      onMoved: (item) => {
        if (state?.transient === item) state.transientAnchor = null
      },
    },
  })
}

function handleShown(url: string, kind: LinkPreviewKind, title: string): void {
  if (!state) return
  state.cache.set(url, { title, kind })
  void recordLinkPreviewHistory(state.settings, { url, title, kind, at: Date.now() }).catch(
    () => undefined,
  )
}

function togglePin(card: PreviewCard): void {
  if (!state) return
  if (card.isPinned) {
    card.setPinned(false)
    state.pinned = state.pinned.filter((item) => item !== card)
    if (state.transient && state.transient !== card) destroyTransient()
    state.transient = card
    state.transientSticky = false
    state.transientAnchor = null
    attachViewportListeners()
    scheduleCardClose(card)
    return
  }
  if (state.transient === card) {
    state.transient = null
    state.transientSticky = false
    state.transientAnchor = null
    detachViewportListeners()
  }
  card.setPinned(true)
  state.pinned.push(card)
  while (state.pinned.length > LINK_PREVIEW_MAX_PINNED) {
    const oldest = state.pinned[0]
    destroyCard(oldest)
  }
}

/**
 * Opens a preview for `target` next to `box`. Reuses the existing transient card when it already shows
 * this URL, so repeated hovers never recreate the iframe.
 */
function showTransient(target: LinkTarget, box: Box, mode: OpenMode, anchor: Element | null): void {
  if (!state) return
  clearCloseTimer()
  const sticky = mode !== 'hover'
  const existing = state.transient
  if (existing && existing.url === target.url) {
    state.transientSticky = sticky || state.transientSticky
    state.transientAnchor = anchor
    placeCard(existing, box)
    return
  }
  destroyTransient()
  const card = makeCard(target, false, state.settings.defaultMode === 'expanded')
  state.transient = card
  state.transientSticky = sticky
  state.transientAnchor = anchor
  card.mount(state.root)
  placeCard(card, box)
  attachViewportListeners()
}

function shouldOpenInNewTab(target: LinkTarget, settings: LinkPreviewSettings): boolean {
  if (!settings.openUnsupportedInNewTab) return false
  if (target.kind === 'unsupported' || target.kind === 'local-file') return true
  return !isKindEnabled(settings, target.kind)
}

function openFromAnchor(anchor: AnchorElement, mode: OpenMode): void {
  if (!state) return
  const target = targetForAnchor(anchor, state.settings)
  if (!target) return
  if (mode !== 'hover' && shouldOpenInNewTab(target, state.settings)) {
    window.open(target.url, '_blank', 'noopener,noreferrer')
    return
  }
  showTransient(target, boxFromRect(anchor.getBoundingClientRect()), mode, anchor)
}

function onPointerOver(event: MouseEvent): void {
  if (!state) return
  const path = event.composedPath()
  if (isOwnPath(path)) {
    clearCloseTimer()
    return
  }
  const anchor = findAnchor(path)
  if (anchor === state.hoverAnchor) return
  clearOpenTimer()
  // The link under the pointer is always tracked, so Alt+L works even when automatic hover previews are off.
  state.hoverAnchor = anchor
  if (!anchor || !state.settings.hoverEnabled) return
  const current = anchor
  state.openTimer = setTimeout(() => {
    if (!state) return
    state.openTimer = null
    if (state.hoverAnchor !== current) return
    openFromAnchor(current, 'hover')
  }, state.settings.hoverDelayMs)
}

function onPointerOut(event: MouseEvent): void {
  if (!state) return
  const anchor = findAnchor(event.composedPath())
  if (!anchor || anchor !== state.hoverAnchor) return
  const next = event.relatedTarget
  if (next instanceof Node && anchor.contains(next)) return
  clearOpenTimer()
  state.hoverAnchor = null
  if (state.transient) scheduleCardClose(state.transient)
}

function onKeyDown(event: KeyboardEvent): void {
  if (!state) return
  if (event.key === 'Escape' && state.transient) {
    destroyTransient()
    return
  }
  if (!state.settings.keyboardEnabled) return
  if (!matchesShortcut(event, state.settings.keyboardShortcut)) return
  // A focused link wins; otherwise the link under the pointer, since focus is usually on the page body.
  const focused = findAnchor(event.composedPath())
  const anchor = focused ?? state.hoverAnchor
  if (!anchor) {
    console.info(
      '[Browser Toolbox link preview] Shortcut pressed, but no link is focused or under the pointer.',
    )
    return
  }
  event.preventDefault()
  console.info('[Browser Toolbox link preview] Shortcut opened a preview.', {
    source: focused ? 'focused link' : 'link under pointer',
    url: anchor.href,
  })
  openFromAnchor(anchor, 'keyboard')
}

function onContextMenu(event: MouseEvent): void {
  if (!state) return
  state.lastContext = {
    x: event.clientX,
    y: event.clientY,
    anchor: findAnchor(event.composedPath()),
  }
}

function bind<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  options: AddEventListenerOptions,
): void {
  const listener = handler as EventListener
  document.addEventListener(type, listener, options)
  state?.cleanups.push(() => document.removeEventListener(type, listener, options))
}

/** Keeps every card inside the viewport after a resize; pinned cards keep their last anchor position. */
function repositionForResize(): void {
  if (!state) return
  for (const card of state.pinned) {
    const box = placedBoxes.get(card)
    if (box) placeCard(card, box)
  }
  if (state.transient && state.transientAnchor?.isConnected) {
    placeCard(state.transient, boxFromRect(state.transientAnchor.getBoundingClientRect()))
  }
}

/** Starts (or re-configures) the preview. Only called when the feature is enabled. */
export function start(settings: LinkPreviewSettings): void {
  if (!settings.enabled) {
    stop()
    return
  }
  if (state) {
    state.settings = settings
    applyRootAttributes()
    if (!settings.hoverEnabled) clearOpenTimer()
    return
  }
  const { host, root } = ensureHost(settings)
  state = {
    settings,
    host,
    root,
    cleanups: [],
    hoverAnchor: null,
    openTimer: null,
    closeTimer: null,
    transient: null,
    transientSticky: false,
    transientAnchor: null,
    pinned: [],
    lastContext: null,
    viewportFrame: null,
    viewportCleanup: null,
    cache: new PreviewMetadataCache(),
  }
  bind('mouseover', onPointerOver, { capture: true, passive: true })
  bind('mouseout', onPointerOut, { capture: true, passive: true })
  bind('keydown', onKeyDown, { capture: true })
  bind('contextmenu', onContextMenu, { capture: true, passive: true })
  const onResize = () => repositionForResize()
  window.addEventListener('resize', onResize, { passive: true })
  state.cleanups.push(() => window.removeEventListener('resize', onResize))

  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onScheme = () => applyRootAttributes()
    media.addEventListener?.('change', onScheme)
    state.cleanups.push(() => media.removeEventListener?.('change', onScheme))
  }
}

/** Removes every listener, timer, card and media element, and the shadow host. */
export function stop(): void {
  if (!state) return
  const current = state
  clearOpenTimer()
  clearCloseTimer()
  detachViewportListeners()
  for (const card of [...current.pinned, ...(current.transient ? [current.transient] : [])])
    card.destroy()
  current.pinned = []
  current.transient = null
  for (const cleanup of current.cleanups) cleanup()
  current.cache.clear()
  current.host.remove()
  state = null
}

/** Context-menu entry point. Opens a sticky preview for `url` next to the last right-click. */
export function openFromMenu(url: string): void {
  if (!state) return
  const context = state.lastContext
  const target = classifyLinkTarget({ href: url, label: '' }, location.href, {
    autoDetect: state.settings.autoDetectContentType,
  })
  if (!target) return
  if (shouldOpenInNewTab(target, state.settings)) {
    window.open(target.url, '_blank', 'noopener,noreferrer')
    return
  }
  const box = context
    ? pointBox(context.x, context.y)
    : pointBox(window.innerWidth / 2, window.innerHeight / 3)
  const anchor = context?.anchor && anchorHref(context.anchor) === url ? context.anchor : null
  showTransient(target, anchor ? boxFromRect(anchor.getBoundingClientRect()) : box, 'menu', anchor)
}
