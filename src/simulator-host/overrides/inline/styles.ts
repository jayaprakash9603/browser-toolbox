import {
  documentStyles as upstreamDocumentStyles,
  shadowStyles as upstreamShadowStyles,
  toShadowCss,
} from '@msim-upstream/inline/styles'

export { toShadowCss }

const PAGE_LOCK =
  'html.__msim-full-open,html.__msim-full-open body{overflow:hidden!important;overscroll-behavior:none!important;}'

const HOST_COVER =
  ':host{display:block!important;position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-width:100%!important;min-height:100%!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-sizing:border-box!important;overflow:hidden!important;background:var(--background,#fdfcf8)!important;z-index:2147483647!important;transform:none!important}:host(:popover-open){inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important}'

/** In-page host is already the viewport; do not fork App.tsx to swap h-screen for h-full. */
const FILL_SCREEN = ':host .h-screen{height:100%!important;width:100%!important}'

export function documentStyles(): string {
  return `${PAGE_LOCK}\n${upstreamDocumentStyles()}`
}

export function shadowStyles(): string {
  return `${HOST_COVER}\n${FILL_SCREEN}\n${upstreamShadowStyles()}`
}
