import { LINK_PREVIEW_EXPANDED } from '@/core/link-preview/constants'
import { compactSizeFor } from '@/core/link-preview/sizing'
import { isKindEnabled } from '@/core/link-preview/settings'
import type { Placement } from '@/core/link-preview/placement'
import {
  DEVICE_SIZES,
  LINK_PREVIEW_SOURCE,
  isLinkPreviewMessage,
  type CardAction,
  type CardInit,
  type CardMode,
  type CardToHostMessage,
  type DeviceMode,
  type DockMode,
  type HostFrameRect,
  type StripState,
} from '@/core/link-preview/protocol'
import { buildHostFrameClipPath } from '@/core/link-preview/hostFrameClip'
import { sendMessage } from '@/core/messaging'
import type { LinkPreviewKind, LinkPreviewSettings, LinkTarget } from '@/core/link-preview/types'

/** Both parts are extension pages (the Web Notes pattern), so they share the simulator design system. */
const CARD_PAGE = 'link-preview.html'
const STRIP_PAGE = 'link-preview.html?part=strip'
const CHIP_SIZE = 44
const CHIP_MARGIN = 16
const CHIP_DRAG_TOLERANCE_PX = 4
const OPEN_MS = 260
const CLOSE_MS = 170
const SIDE_DOCK_WIDTH = 440
const BAR_DOCK_HEIGHT = 340
/** The action strip is a slim vertical column, as tall as the card, beside it. */
const STRIP_WIDTH = 40
const STRIP_GAP = 6
const VIEW_MARGIN = 8
const HOST_FRAME_ATTR = 'data-lp-host-content'

interface HostFrameSyncState {
  url: string
  reloadKey: number
  visible: boolean
  rect: HostFrameRect
  cutout: HostFrameRect | null
  device: DeviceMode
  scale: number
}

export interface PreviewCardCallbacks {
  onClose(card: PreviewCard): void
  onPinToggle(card: PreviewCard): void
  onPointerEnter(card: PreviewCard): void
  onPointerLeave(card: PreviewCard): void
  /** Fired when the card confirms a URL is shown, for the metadata cache and optional history. */
  onShown(card: PreviewCard, url: string, kind: LinkPreviewKind, title: string): void
  /** The user dragged the card; it no longer follows its link on scroll. */
  onMoved(card: PreviewCard): void
}

export interface PreviewCardOptions {
  target: LinkTarget
  settings: LinkPreviewSettings
  pageUrl: string
  pinned: boolean
  expanded: boolean
  callbacks: PreviewCardCallbacks
}

/** Host-to-card payloads without the shared `source` tag, which `post` adds. */
type CardPayload =
  | { type: 'init'; payload: CardInit }
  | { type: 'pinned'; pinned: boolean }
  | { type: 'action'; action: CardAction }
  | { type: 'mode'; mode: CardMode }

function extensionOrigin(): string {
  try {
    return new URL(chrome.runtime.getURL('')).origin
  } catch {
    return ''
  }
}

function hostInitial(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return host.charAt(0).toUpperCase() || '•'
  } catch {
    return '•'
  }
}

function resolveTheme(settings: LinkPreviewSettings): 'light' | 'dark' {
  if (settings.theme === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return settings.theme
}

/**
 * One floating preview: the card iframe (URL bar and page) plus a slim side strip iframe placed
 * beside it, outside the card. The host owns position, size, dock, pin state and message routing.
 */
export class PreviewCard {
  readonly el: HTMLIFrameElement
  readonly strip: HTMLIFrameElement
  private readonly options: PreviewCardOptions
  private readonly origin = extensionOrigin()
  private readonly listener: (event: MessageEvent) => void
  private currentUrl: string
  private currentLabel: string
  private mode: CardMode
  private pinned: boolean
  private dock: DockMode = 'floating'
  private canBack = false
  private canForward = false
  private infoOpen = false
  private placement: Placement | null = null
  private viewport = { width: 0, height: 0 }
  private stripContentHeight = 0
  private pos = { left: 0, top: 0 }
  private destroyed = false
  private restoreMode: CardMode = 'compact'
  private chipPos: { left: number; top: number } | null = null
  private chipDragged = false
  private readonly chip: HTMLButtonElement
  private hostRoot: HTMLElement | null = null
  private hostContent: HTMLIFrameElement | null = null
  private hostFrameSync: HostFrameSyncState | null = null
  private hostFrameLoadedKey = ''
  private framingClientId = ''
  private framingWebsiteUrl = ''

  constructor(options: PreviewCardOptions) {
    this.options = options
    this.currentUrl = options.target.url
    this.currentLabel = options.target.label
    this.mode = options.expanded ? 'expanded' : 'compact'
    this.pinned = options.pinned
    this.el = this.frame('Link preview', 'data-lp-card')
    this.strip = this.frame('Preview actions', 'data-lp-strip')
    this.chip = this.createChip()
    this.listener = (event) => this.onMessage(event)
  }

  get url(): string {
    return this.currentUrl
  }

  get isPinned(): boolean {
    return this.pinned
  }

  get isDocked(): boolean {
    return this.dock !== 'floating'
  }

  private frame(title: string, attribute: string): HTMLIFrameElement {
    const frame = document.createElement('iframe')
    frame.setAttribute(attribute, '')
    frame.title = title
    frame.setAttribute('allow', 'clipboard-write')
    frame.setAttribute('allowtransparency', 'true')
    frame.style.cssText =
      'position:fixed;border:0;background:transparent;color-scheme:normal;border-radius:16px;' +
      'box-shadow:0 28px 60px -18px rgba(26,22,40,.28);pointer-events:auto;display:block;'
    return frame
  }

  /** Attaches the card and its strip. Each part reports ready, then receives its state. */
  mount(root: HTMLElement): void {
    this.hostRoot = root
    window.addEventListener('message', this.listener)
    for (const frame of [this.el, this.strip]) {
      frame.addEventListener('pointerenter', () => this.options.callbacks.onPointerEnter(this))
      frame.addEventListener('pointerleave', () => this.options.callbacks.onPointerLeave(this))
    }
    root.append(this.el, this.strip, this.chip)
    this.el.src = chrome.runtime.getURL(CARD_PAGE)
    this.strip.src = chrome.runtime.getURL(STRIP_PAGE)
    this.animateIn(this.el)
    this.animateIn(this.strip)
  }

  setPinned(pinned: boolean): void {
    this.pinned = pinned
    if (!pinned && this.mode === 'minimized') this.setMode(this.restoreMode)
    this.postCard({ type: 'pinned', pinned })
    this.postStrip()
  }

  /** Size for the current mode, bounded by the viewport. */
  size(viewport: { width: number; height: number }): { width: number; height: number } {
    return { width: this.widthFor(viewport), height: this.heightFor(viewport) }
  }

  place(placement: Placement, viewport: { width: number; height: number }): void {
    this.placement = placement
    this.viewport = viewport
    const docked = this.dockGeometry(viewport)
    if (docked) {
      this.setBox(docked.left, docked.top, docked.width, docked.height)
      this.el.style.maxWidth = `${viewport.width}px`
      this.el.style.maxHeight = `${viewport.height}px`
      this.el.dataset.side = this.dock
      this.el.style.transformOrigin = 'top center'
    } else {
      const size = this.size(viewport)
      this.setBox(placement.left, placement.top, size.width, size.height)
      this.el.style.maxWidth = `${placement.maxWidth}px`
      this.el.style.maxHeight = `${placement.maxHeight}px`
      this.el.dataset.side = placement.side
      this.el.style.transformOrigin = placement.side === 'above' ? 'bottom center' : 'top center'
    }
    this.updateStrip()
  }

  setMode(next: CardMode): void {
    if (next === this.mode) return
    if (next === 'minimized') {
      if (!this.pinned) return
      this.restoreMode = this.mode
    }
    this.mode = next
    const minimized = next === 'minimized'
    this.el.style.display = minimized ? 'none' : 'block'
    this.chip.style.display = minimized ? 'flex' : 'none'
    if (minimized) {
      this.showChip()
    } else if (this.placement) {
      this.place(this.placement, this.viewport)
      this.animateIn(this.el)
    }
    this.postCard({ type: 'mode', mode: next })
    this.postStrip()
    this.syncHostContentFrame()
  }

  private showChip(): void {
    this.chip.textContent = hostInitial(this.currentUrl)
    this.chip.title = this.currentLabel
    this.chip.setAttribute('aria-label', `Restore preview: ${this.currentLabel}`)
    const origin = this.chipPos ?? {
      left: window.innerWidth - CHIP_SIZE - CHIP_MARGIN,
      top: window.innerHeight - CHIP_SIZE - CHIP_MARGIN,
    }
    this.moveChip(origin.left, origin.top)
    this.animateIn(this.chip)
  }

  private moveChip(left: number, top: number): void {
    const maxLeft = Math.max(0, window.innerWidth - CHIP_SIZE)
    const maxTop = Math.max(0, window.innerHeight - CHIP_SIZE)
    this.chipPos = {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop),
    }
    this.chip.style.left = `${this.chipPos.left}px`
    this.chip.style.top = `${this.chipPos.top}px`
  }

  private createChip(): HTMLButtonElement {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.setAttribute('data-lp-chip', '')
    chip.style.cssText =
      `position:fixed;display:none;align-items:center;justify-content:center;width:${CHIP_SIZE}px;height:${CHIP_SIZE}px;` +
      'margin:0;padding:0;border:0;border-radius:50%;background:#6965db;color:#fff;' +
      'font:700 17px/1 system-ui,sans-serif;box-shadow:0 12px 28px -10px rgba(26,22,40,.55);' +
      'cursor:grab;touch-action:none;user-select:none;pointer-events:auto;'
    this.attachChipDrag(chip)
    return chip
  }

  private attachChipDrag(chip: HTMLButtonElement): void {
    let grab: { pointerX: number; pointerY: number; origin: { left: number; top: number } } | null =
      null
    chip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      this.chipDragged = false
      grab = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        origin: { ...(this.chipPos ?? { left: 0, top: 0 }) },
      }
      chip.setPointerCapture(event.pointerId)
      chip.style.cursor = 'grabbing'
      if (typeof chip.animate === 'function')
        chip.animate([{ transform: 'scale(0.86)' }, { transform: 'scale(1)' }], {
          duration: 180,
          easing: 'ease-out',
        })
    })
    chip.addEventListener('pointermove', (event) => {
      if (!grab) return
      const dx = event.clientX - grab.pointerX
      const dy = event.clientY - grab.pointerY
      if (!this.chipDragged && Math.hypot(dx, dy) < CHIP_DRAG_TOLERANCE_PX) return
      this.chipDragged = true
      this.moveChip(grab.origin.left + dx, grab.origin.top + dy)
    })
    const release = () => {
      grab = null
      chip.style.cursor = 'grab'
    }
    chip.addEventListener('pointerup', release)
    chip.addEventListener('pointercancel', release)
    chip.addEventListener('click', () => {
      if (this.chipDragged) {
        this.chipDragged = false
        return
      }
      this.setMode(this.restoreMode)
    })
  }

  /** Stops both parts at once, then fades them out (when animations are on) before removal. */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    void this.releaseFramingRules()
    this.clearHostContentFrame()
    window.removeEventListener('message', this.listener)
    this.chip.remove()
    for (const frame of [this.el, this.strip]) {
      if (
        this.options.settings.animations &&
        frame.isConnected &&
        typeof frame.animate === 'function'
      ) {
        frame.style.pointerEvents = 'none'
        const anim = frame.animate(
          [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: 'scale(0.96)' },
          ],
          { duration: CLOSE_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
        )
        anim.onfinish = () => frame.remove()
        setTimeout(() => frame.remove(), CLOSE_MS + 50)
      } else {
        frame.remove()
      }
    }
  }

  private setBox(left: number, top: number, width: number, height: number): void {
    this.pos = { left, top }
    this.el.style.left = `${left}px`
    this.el.style.top = `${top}px`
    this.el.style.width = `${width}px`
    this.el.style.height = `${height}px`
    this.applyHostFrameGeometry()
  }

  /**
   * Puts the action strip as a vertical column beside the card, as tall as the card. Left and right
   * docks keep it on their screen edge; bars keep it on the right; a floating card uses the side with
   * room (right first), and overlays the card's right edge only when neither side has room.
   */
  private updateStrip(): void {
    const hidden = this.mode === 'minimized' || !this.placement
    this.strip.style.display = hidden ? 'none' : 'block'
    if (hidden) return
    const width = parseFloat(this.el.style.width) || 0
    const cardHeight = parseFloat(this.el.style.height) || 0
    const { left, top } = this.pos
    const side = this.stripSide(width)
    let stripLeft: number
    if (side === 'left') stripLeft = left - STRIP_GAP - STRIP_WIDTH
    else if (side === 'right') stripLeft = left + width + STRIP_GAP
    else stripLeft = left + width - STRIP_WIDTH - STRIP_GAP
    const stripHeight = this.stripContentHeight > 0 ? Math.min(this.stripContentHeight, cardHeight) : cardHeight
    this.strip.style.left = `${stripLeft}px`
    this.strip.style.top = `${top + (cardHeight - stripHeight) / 2}px`
    this.strip.style.width = `${STRIP_WIDTH}px`
    this.strip.style.height = `${stripHeight}px`
  }

  private stripSide(width: number): 'left' | 'right' | 'overlay' {
    if (this.dock === 'left') return 'left'
    if (this.dock !== 'floating') return 'right'
    const { left } = this.pos
    if (left + width + STRIP_GAP + STRIP_WIDTH <= this.viewport.width - VIEW_MARGIN) return 'right'
    if (left - STRIP_GAP - STRIP_WIDTH >= VIEW_MARGIN) return 'left'
    return 'overlay'
  }

  /** Width for the mode, leaving room for the action strip beside the card and the viewport margins. */
  private widthFor(viewport: { width: number; height: number }): number {
    const preferred =
      this.mode === 'expanded'
        ? LINK_PREVIEW_EXPANDED.width
        : compactSizeFor(this.options.settings).width
    const room = viewport.width - VIEW_MARGIN * 2 - STRIP_WIDTH - STRIP_GAP
    return Math.min(preferred, Math.max(320, room))
  }

  /** Height for the mode, never taller than the viewport minus its margins. */
  private heightFor(viewport: { width: number; height: number }): number {
    const preferred =
      this.mode === 'expanded'
        ? LINK_PREVIEW_EXPANDED.height
        : compactSizeFor(this.options.settings).height
    return Math.min(preferred, Math.max(240, viewport.height - VIEW_MARGIN * 2))
  }

  /**
   * Edge-docked geometry (sidebar or bar), leaving the viewport margin and the strip's column;
   * null when floating. The strip sits on the screen edge: left for the left sidebar, right otherwise.
   */
  private dockGeometry(viewport: {
    width: number
    height: number
  }): { left: number; top: number; width: number; height: number } | null {
    const reserved = STRIP_WIDTH + STRIP_GAP
    const sideHeight = Math.max(240, viewport.height - VIEW_MARGIN * 2)
    const barWidth = viewport.width - VIEW_MARGIN * 2 - reserved
    const barHeight = Math.min(BAR_DOCK_HEIGHT, viewport.height - VIEW_MARGIN * 2)
    switch (this.dock) {
      case 'right': {
        const width = Math.min(SIDE_DOCK_WIDTH, viewport.width - VIEW_MARGIN * 2 - reserved)
        return {
          left: Math.max(
            VIEW_MARGIN,
            viewport.width - VIEW_MARGIN - STRIP_WIDTH - STRIP_GAP - width,
          ),
          top: VIEW_MARGIN,
          width,
          height: sideHeight,
        }
      }
      case 'left':
        return {
          left: VIEW_MARGIN + reserved,
          top: VIEW_MARGIN,
          width: Math.min(SIDE_DOCK_WIDTH, viewport.width - VIEW_MARGIN * 2 - reserved),
          height: sideHeight,
        }
      case 'top':
        return { left: VIEW_MARGIN, top: VIEW_MARGIN, width: barWidth, height: barHeight }
      case 'bottom':
        return {
          left: VIEW_MARGIN,
          top: Math.max(VIEW_MARGIN, viewport.height - BAR_DOCK_HEIGHT - VIEW_MARGIN),
          width: barWidth,
          height: barHeight,
        }
      default:
        return null
    }
  }

  private animateIn(frame: HTMLElement): void {
    if (!this.options.settings.animations || typeof frame.animate !== 'function') return
    frame.animate(
      [
        { opacity: 0, transform: 'translateY(6px) scale(0.92)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: OPEN_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' },
    )
  }

  private postCard(message: CardPayload): void {
    this.el.contentWindow?.postMessage({ source: LINK_PREVIEW_SOURCE, ...message }, '*')
  }

  private postStrip(): void {
    const state: StripState = {
      url: this.currentUrl,
      label: this.currentLabel,
      pinned: this.pinned,
      dock: this.dock,
      mode: this.mode,
      canBack: this.canBack,
      canForward: this.canForward,
      infoOpen: this.infoOpen,
      theme: resolveTheme(this.options.settings),
    }
    this.strip.contentWindow?.postMessage(
      { source: LINK_PREVIEW_SOURCE, type: 'strip-state', state },
      '*',
    )
  }

  private onMessage(event: MessageEvent): void {
    if (this.destroyed) return
    if (this.origin && event.origin !== this.origin) return
    if (!isLinkPreviewMessage(event.data)) return
    if (event.source === this.strip.contentWindow)
      this.onStripMessage(event.data as unknown as CardToHostMessage)
    else if (event.source === this.el.contentWindow)
      this.onCardMessage(event.data as unknown as CardToHostMessage)
  }

  /** The strip asks for an action: pin, close, layout and minimize are handled here; navigation goes to the card. */
  private onStripMessage(message: CardToHostMessage): void {
    switch (message.type) {
      case 'ready':
        this.postStrip()
        return
      case 'strip-height':
        this.stripContentHeight = Math.max(0, message.height)
        this.updateStrip()
        return
      case 'pin':
        this.options.callbacks.onPinToggle(this)
        return
      case 'close':
        void this.releaseFramingRules()
        this.clearHostContentFrame()
        this.options.callbacks.onClose(this)
        return
      case 'dock':
        this.dock = message.dock
        if (this.placement) this.place(this.placement, this.viewport)
        this.postStrip()
        return
      case 'mode':
        this.setMode(message.mode)
        return
      case 'action':
        this.postCard({ type: 'action', action: message.action })
        return
      default:
        return
    }
  }

  private onCardMessage(message: CardToHostMessage): void {
    switch (message.type) {
      case 'ready':
        this.postCard({ type: 'init', payload: this.initPayload() })
        return
      case 'pin':
        this.options.callbacks.onPinToggle(this)
        return
      case 'close':
        void this.releaseFramingRules()
        this.clearHostContentFrame()
        this.options.callbacks.onClose(this)
        return
      case 'mode':
        this.setMode(message.mode)
        return
      case 'state':
        this.canBack = message.canBack
        this.canForward = message.canForward
        this.infoOpen = message.infoOpen
        this.currentUrl = message.url
        this.currentLabel = message.label
        this.postStrip()
        return
      case 'shown':
        this.currentUrl = message.url
        this.options.callbacks.onShown(this, message.url, message.kind, message.title)
        return
      case 'dock':
        this.dock = message.dock
        if (this.placement) this.place(this.placement, this.viewport)
        this.postStrip()
        return
      case 'move': {
        if (!this.placement || this.isDocked) return
        const size = this.size(this.viewport)
        const left = Math.min(
          Math.max(0, this.pos.left + message.dx),
          this.viewport.width - size.width,
        )
        const top = Math.min(
          Math.max(0, this.pos.top + message.dy),
          this.viewport.height - size.height,
        )
        this.setBox(left, top, size.width, size.height)
        this.updateStrip()
        this.options.callbacks.onMoved(this)
        return
      }
      case 'host-frame-sync':
        this.hostFrameSync = {
          url: message.url,
          reloadKey: message.reloadKey,
          visible: message.visible,
          rect: message.rect,
          cutout: message.cutout,
          device: message.device,
          scale: message.scale,
        }
        this.syncHostContentFrame()
        return
      case 'host-frame-clear':
        this.hostFrameSync = null
        this.clearHostContentFrame()
        return
      case 'framing-release':
        this.framingClientId = message.clientId
        this.framingWebsiteUrl = message.url
        void this.releaseFramingRules()
        return
      case 'open-here':
        window.location.href = message.url
        return
      default:
        return
    }
  }

  private async releaseFramingRules(): Promise<void> {
    if (!this.framingClientId) return
    const clientId = this.framingClientId
    const url = this.framingWebsiteUrl
    this.framingClientId = ''
    this.framingWebsiteUrl = ''
    await sendMessage<boolean>({
      type: 'LINK_PREVIEW_FRAMING_SET',
      allowed: false,
      clientId,
      url,
    }).catch(() => undefined)
  }

  private ensureHostContentFrame(): HTMLIFrameElement | null {
    if (!this.hostRoot) return null
    if (!this.hostContent) {
      const frame = document.createElement('iframe')
      frame.setAttribute(HOST_FRAME_ATTR, '')
      frame.title = 'Link preview content'
      frame.referrerPolicy = 'strict-origin-when-cross-origin'
      frame.style.cssText =
        'position:fixed;border:0;margin:0;padding:0;display:block;pointer-events:auto;background:#fff;'
      frame.addEventListener('load', () => this.onHostContentLoad())
      frame.addEventListener('pointerenter', () => this.options.callbacks.onPointerEnter(this))
      frame.addEventListener('pointerleave', () => this.options.callbacks.onPointerLeave(this))
      this.hostRoot.append(frame)
      this.hostContent = frame
    }
    return this.hostContent
  }

  private clearHostContentFrame(): void {
    this.hostFrameSync = null
    this.hostFrameLoadedKey = ''
    this.hostContent?.remove()
    this.hostContent = null
  }

  private syncHostContentFrame(): void {
    const sync = this.hostFrameSync
    if (!sync) {
      this.clearHostContentFrame()
      return
    }
    const frame = this.ensureHostContentFrame()
    if (!frame) return
    const loadKey = `${sync.url}#${sync.reloadKey}`
    const deviceMenuCovers = sync.device !== 'fit' && sync.cutout !== null
    const visible = sync.visible && this.mode !== 'minimized' && !deviceMenuCovers
    frame.style.display = visible ? 'block' : 'none'
    frame.style.visibility = visible ? 'visible' : 'hidden'
    frame.style.pointerEvents = visible ? 'auto' : 'none'
    this.applyHostFrameGeometry()
    if (!visible) return
    if (frame.dataset.loadKey !== loadKey) {
      frame.dataset.loadKey = loadKey
      this.hostFrameLoadedKey = ''
      frame.removeAttribute('src')
      frame.src = sync.url
    }
  }

  private applyHostFrameGeometry(): void {
    const sync = this.hostFrameSync
    const frame = this.hostContent
    if (!sync || !frame) return
    const { rect, device, scale } = sync
    const left = this.pos.left + rect.left
    const top = this.pos.top + rect.top
    const frameSize = device === 'fit' ? null : DEVICE_SIZES[device]
    if (frameSize) {
      frame.style.left = `${left + rect.width / 2}px`
      frame.style.top = `${top + 12}px`
      frame.style.width = `${frameSize.width}px`
      frame.style.height = `${frameSize.height}px`
      frame.style.transform = `translateX(-50%) scale(${scale})`
      frame.style.transformOrigin = 'top center'
      frame.style.borderRadius = '24px'
      frame.style.border = '1px solid rgba(15,23,42,.12)'
      frame.style.clipPath = 'none'
    } else {
      frame.style.left = `${left}px`
      frame.style.top = `${top}px`
      frame.style.width = `${Math.max(0, rect.width)}px`
      frame.style.height = `${Math.max(0, rect.height)}px`
      frame.style.transform = 'none'
      frame.style.transformOrigin = ''
      frame.style.borderRadius = '0 0 15px 15px'
      frame.style.border = '0'
      frame.style.clipPath = buildHostFrameClipPath(
        Math.max(0, rect.width),
        Math.max(0, rect.height),
        sync.cutout,
      )
    }
  }

  private onHostContentLoad(): void {
    const sync = this.hostFrameSync
    const frame = this.hostContent
    if (!sync || !frame) return
    const loadKey = `${sync.url}#${sync.reloadKey}`
    if (frame.dataset.loadKey !== loadKey) return
    let href = sync.url
    try {
      const current = frame.contentWindow?.location.href
      if (current && current !== 'about:blank' && !current.startsWith('chrome-error://')) {
        href = current
      }
    } catch {
      // Cross-origin pages keep the requested URL.
    }
    if (this.hostFrameLoadedKey === loadKey) return
    this.hostFrameLoadedKey = loadKey
    this.el.contentWindow?.postMessage(
      {
        source: LINK_PREVIEW_SOURCE,
        type: 'host-frame-ready',
        url: href,
        reloadKey: sync.reloadKey,
      },
      '*',
    )
    this.el.contentWindow?.postMessage(
      { source: LINK_PREVIEW_SOURCE, type: 'host-frame-url', url: href },
      '*',
    )
  }

  private initPayload(): CardInit {
    const s = this.options.settings
    return {
      url: this.currentUrl,
      label: this.options.target.label,
      kind: this.options.target.kind,
      pageUrl: this.options.pageUrl,
      pinned: this.pinned,
      mode: this.mode,
      theme: resolveTheme(s),
      animations: s.animations,
      historyEnabled: s.historyEnabled,
      autoDetectContentType: s.autoDetectContentType,
      kindEnabled: {
        website: isKindEnabled(s, 'website'),
        pdf: isKindEnabled(s, 'pdf'),
        image: isKindEnabled(s, 'image'),
        video: isKindEnabled(s, 'video'),
        'local-html': isKindEnabled(s, 'local-html'),
      },
      openUnsupportedInNewTab: s.openUnsupportedInNewTab,
      dock: this.dock,
    }
  }
}
