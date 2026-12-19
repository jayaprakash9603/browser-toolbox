export const PAGE_DRAW_MESSAGE = 'one-panel-page-draw'
export const PAGE_DRAW_HOST_MESSAGE = 'one-panel-page-draw-host'

export type PageDrawHostAction =
  | 'close'
  | 'clickThrough'
  | 'seeThrough'
  | 'ready'
  | 'recorderOverlay'
  | 'recorderPointer'
  | 'pageClick'
  | 'scrollBy'
  | 'scrollTo'
  | 'requestScroll'
  | 'passThrough'
  | 'toolbarRects'
  | 'toolbarHover'

export type RecorderOverlayCommand = {
  op: 'dock' | 'cursor' | 'tool' | 'webcam' | 'ripple' | 'pointer' | 'style' | 'addText'
  on?: boolean
  mode?: string
  tool?: string
  color?: string
  brush?: string
  stamp?: string
  text?: string
  phase?: 'down' | 'move' | 'up' | 'cancel'
  x?: number
  y?: number
  button?: number
}

export function postToPageDrawHost(
  action: PageDrawHostAction,
  extra?: Record<string, unknown>,
): void {
  window.parent.postMessage({ source: PAGE_DRAW_MESSAGE, action, ...extra }, '*')
}
