import { WEB_NOTES_HIT_PAD_ATTR } from '@/core/webNotes/constants'
import type { WebNoteHitRect } from '@/core/webNotes/types'

export function syncWebNotesHitPads(
  wrap: HTMLElement,
  rects: WebNoteHitRect[],
  onEnter: (event: Event) => void,
): void {
  for (const node of [...wrap.querySelectorAll(`[${WEB_NOTES_HIT_PAD_ATTR}]`)]) node.remove()
  for (const rect of rects) {
    if (rect.w < 1 || rect.h < 1) continue
    const pad = document.createElement('div')
    pad.setAttribute(WEB_NOTES_HIT_PAD_ATTR, '')
    pad.style.cssText =
      `position:absolute;left:${Math.round(rect.x)}px;top:${Math.round(rect.y)}px;` +
      `width:${Math.round(rect.w)}px;height:${Math.round(rect.h)}px;` +
      'pointer-events:auto;background:transparent;z-index:0'
    pad.addEventListener('pointerenter', onEnter)
    pad.addEventListener('mouseenter', onEnter)
    wrap.appendChild(pad)
  }
}
