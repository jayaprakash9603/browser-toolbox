import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  camerasMatchPageScroll,
  isPagePinWheelTarget,
  normalizeWheelDelta,
  pageScrollToExcalidrawCamera,
  shouldPinDrawingsToPage,
} from '@/tools/design/draw/pageScrollCamera'

describe('recording page-pinned Draw camera', () => {
  it('pins drawings to the page only while recording is see-through', () => {
    expect(shouldPinDrawingsToPage(true, true)).toBe(true)
    expect(shouldPinDrawingsToPage(true, false)).toBe(false)
    expect(shouldPinDrawingsToPage(false, true)).toBe(false)
    expect(shouldPinDrawingsToPage(false, false)).toBe(false)
  })

  it('maps page scroll so drawings stay on that website location', () => {
    expect(pageScrollToExcalidrawCamera({ left: 40, top: 320 })).toEqual({ scrollX: -40, scrollY: -320 })
    expect(camerasMatchPageScroll({ scrollX: -40, scrollY: -320 }, { left: 40, top: 320 })).toBe(true)
    expect(camerasMatchPageScroll({ scrollX: 0, scrollY: 0 }, { left: 40, top: 320 })).toBe(false)
  })

  it('normalizes wheel deltas from lines and pages', () => {
    expect(normalizeWheelDelta(80, 0, 900)).toBe(80)
    expect(normalizeWheelDelta(3, 1, 900)).toBe(48)
    expect(normalizeWheelDelta(1, 2, 900)).toBe(900)
  })

  it('forwards wheel from the canvas, not from Draw chrome', () => {
    const canvas = document.createElement('canvas')
    const toolbar = document.createElement('div')
    toolbar.className = 'App-toolbar'
    toolbar.append(document.createElement('button'))
    document.body.append(canvas, toolbar)
    expect(isPagePinWheelTarget(canvas)).toBe(true)
    expect(isPagePinWheelTarget(toolbar.querySelector('button'))).toBe(false)
    canvas.remove()
    toolbar.remove()
    const canvasSource = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/DrawCanvas.tsx'), 'utf8')
    expect(canvasSource).toContain('one-panel-draw-canvas--page-pinned')
    expect(canvasSource).toContain('useRecordingPageScroll')
  })
})
