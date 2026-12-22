import type { LinkPreviewKind } from './types'

/** Marks every message between the page host, the card page and the framed website. */
export const LINK_PREVIEW_SOURCE = 'browser-toolbox:link-preview'

export type CardMode = 'compact' | 'expanded' | 'minimized'
export type DeviceMode = 'fit' | 'phone' | 'tablet'
/** Where the card sits: floating next to the link, or docked to a viewport edge. */
export type DockMode = 'floating' | 'right' | 'left' | 'top' | 'bottom'
export const DOCK_MODES: DockMode[] = ['floating', 'right', 'left', 'top', 'bottom']

export const DEVICE_SIZES: Record<Exclude<DeviceMode, 'fit'>, { width: number; height: number }> = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
}

export interface HostFrameRect {
  left: number
  top: number
  width: number
  height: number
}

/** Everything the card page needs to render one preview. Sent once after the card reports ready. */
export interface CardInit {
  url: string
  label: string
  kind: LinkPreviewKind
  pageUrl: string
  pinned: boolean
  mode: CardMode
  theme: 'light' | 'dark'
  animations: boolean
  historyEnabled: boolean
  autoDetectContentType: boolean
  /** Per-kind switches from Link Preview settings. */
  kindEnabled: Partial<Record<LinkPreviewKind, boolean>>
  openUnsupportedInNewTab: boolean
  dock: DockMode
}

/** Messages the card page sends to the host page. */
export type CardToHostMessage =
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'ready' }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'pin' }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'close' }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'mode'; mode: CardMode }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'navigate'; url: string }
  | {
      source: typeof LINK_PREVIEW_SOURCE
      type: 'shown'
      url: string
      kind: LinkPreviewKind
      title: string
    }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'open-here'; url: string }
  /** Header drag, in CSS pixels, from the card's pointer movement. */
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'move'; dx: number; dy: number }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'dock'; dock: DockMode }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'strip-height'; height: number }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'action'; action: CardAction }
  | {
      source: typeof LINK_PREVIEW_SOURCE
      type: 'state'
      canBack: boolean
      canForward: boolean
      infoOpen: boolean
      url: string
      label: string
    }
  | {
      source: typeof LINK_PREVIEW_SOURCE
      type: 'host-frame-sync'
      url: string
      reloadKey: number
      visible: boolean
      rect: HostFrameRect
      cutout: HostFrameRect | null
      device: DeviceMode
      scale: number
    }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'host-frame-clear' }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'framing-release'; clientId: string; url: string }

/** Messages the host page sends to the card page. */
export type HostToCardMessage =
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'init'; payload: CardInit }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'pinned'; pinned: boolean }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'action'; action: CardAction }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'strip-state'; state: StripState }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'mode'; mode: CardMode }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'host-frame-ready'; url: string; reloadKey: number }
  | { source: typeof LINK_PREVIEW_SOURCE; type: 'host-frame-url'; url: string }

/** Actions the side strip asks the card to perform (the card owns navigation and its own panels). */
export type CardAction =
  | 'back'
  | 'forward'
  | 'reload'
  | 'copy-link'
  | 'copy-title'
  | 'toggle-info'
  | 'open-here'
  | 'open-tab'

/** What the side strip shows, pushed from the host whenever the card reports a change. */
export interface StripState {
  url: string
  label: string
  pinned: boolean
  dock: DockMode
  mode: CardMode
  canBack: boolean
  canForward: boolean
  infoOpen: boolean
  theme: 'light' | 'dark'
}

/** Sent by a framed website's own content script, so a page that never ran it was not shown to the user. */
export const FRAME_READY_TYPE = 'frame-ready'
/** Sent by a framed page whenever its own address changes (in-page links, history, hash). */
export const FRAME_URL_TYPE = 'frame-url'
/** Sent by the card to a framed page once it is ready, so only shown previews watch their address. */
export const FRAME_WATCH_TYPE = 'frame-watch'

export function isLinkPreviewMessage(
  value: unknown,
): value is { source: typeof LINK_PREVIEW_SOURCE; type: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { source?: unknown }).source === LINK_PREVIEW_SOURCE &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}
