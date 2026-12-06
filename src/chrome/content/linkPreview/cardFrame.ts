import { LINK_PREVIEW_COMPACT, LINK_PREVIEW_EXPANDED } from '@/core/link-preview/constants'
import { isKindEnabled } from '@/core/link-preview/settings'
import type { Placement } from '@/core/link-preview/placement'
import {
  LINK_PREVIEW_SOURCE,
  isLinkPreviewMessage,
  type CardAction,
  type CardInit,
  type CardMode,
  type CardToHostMessage,
  type DockMode,
  type StripState,
} from '@/core/link-preview/protocol'
import type { LinkPreviewKind, LinkPreviewSettings, LinkTarget } from '@/core/link-preview/types'

/** Both parts are extension pages (the Web Notes pattern), so they share the simulator design system. */
const CARD_PAGE = 'link-preview.html'
const STRIP_PAGE = 'link-preview.html?part=strip'
const MINIMIZED_HEIGHT = 56
const OPEN_MS = 260
const CLOSE_MS = 170
const SIDE_DOCK_WIDTH = 440
const BAR_DOCK_HEIGHT = 340
/** The action strip is a slim vertical column, as tall as the card, beside it. */
const STRIP_WIDTH = 40
const STRIP_GAP = 6
const VIEW_MARGIN = 8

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

function extensionOrigin(): string {
  try {
    return new URL(chrome.runtime.getURL('')).origin
  } catch {
    return ''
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
  private pos = { left: 0, top: 0 }
  private destroyed = false

  constructor(options: PreviewCardOptions) {
    this.options = options
    this.currentUrl = options.target.url
    this.currentLabel = options.target.label
    this.mode = options.expanded ? 'expanded' : 'compact'
    this.pinned = options.pinned
    this.el = this.frame('Link preview', 'data-lp-card')
    this.strip = this.frame('Preview actions', 'data-lp-strip')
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
    window.addEventListener('message', this.listener)
    for (const frame of [this.el, this.strip]) {
      frame.addEventListener('pointerenter', () => this.options.callbacks.onPointerEnter(this))
      frame.addEventListener('pointerleave', () => this.options.callbacks.onPointerLeave(this))
    }
    root.append(this.el, this.strip)
    this.el.src = chrome.runtime.getURL(CARD_PAGE)
    this.strip.src = chrome.runtime.getURL(STRIP_PAGE)
    this.animateIn(this.el)
    this.animateIn(this.strip)
  }

  setPinned(pinned: boolean): void {
    this.pinned = pinned
    this.postCard({ type: 'pinned', pinned })
    this.postStrip()
  }

  /** Size for the current mode, bounded by the viewport. */
  size(viewport: { width: number; height: number }): { width: number; height: number } {
    if (this.mode === 'minimized')
      return { width: this.widthFor(viewport), height: MINIMIZED_HEIGHT }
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

  /** Stops both parts at once, then fades them out (when animations are on) before removal. */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    window.removeEventListener('message', this.listener)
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
    const height = parseFloat(this.el.style.height) || 0
    const { left, top } = this.pos
    const side = this.stripSide(width)
    let stripLeft: number
    if (side === 'left') stripLeft = left - STRIP_GAP - STRIP_WIDTH
    else if (side === 'right') stripLeft = left + width + STRIP_GAP
    else stripLeft = left + width - STRIP_WIDTH - STRIP_GAP
    this.strip.style.left = `${stripLeft}px`
    this.strip.style.top = `${top}px`
    this.strip.style.width = `${STRIP_WIDTH}px`
    this.strip.style.height = `${height}px`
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
        : this.options.settings.width || LINK_PREVIEW_COMPACT.width
    const room = viewport.width - VIEW_MARGIN * 2 - STRIP_WIDTH - STRIP_GAP
    return Math.min(preferred, Math.max(320, room))
  }

  /** Height for the mode, never taller than the viewport minus its margins. */
  private heightFor(viewport: { width: number; height: number }): number {
    const preferred =
      this.mode === 'expanded'
        ? LINK_PREVIEW_EXPANDED.height
        : this.options.settings.height || LINK_PREVIEW_COMPACT.height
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

  private animateIn(frame: HTMLIFrameElement): void {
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
      case 'pin':
        this.options.callbacks.onPinToggle(this)
        return
      case 'close':
        this.options.callbacks.onClose(this)
        return
      case 'dock':
        this.dock = message.dock
        if (this.placement) this.place(this.placement, this.viewport)
        this.postStrip()
        return
      case 'mode':
        this.mode = message.mode
        if (this.placement) this.place(this.placement, this.viewport)
        this.postStrip()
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
        this.options.callbacks.onClose(this)
        return
      case 'mode':
        this.mode = message.mode
        if (this.placement) this.place(this.placement, this.viewport)
        this.postStrip()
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
      case 'open-here':
        window.location.href = message.url
        return
      default:
        return
    }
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
