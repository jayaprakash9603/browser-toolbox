import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  ensureOverlayToolbarMount,
  ensureRecorderHitMount,
  findToolbarToolsRow,
  removeRecorderHitMount,
} from '@/tools/design/draw/overlayToolbarMount'

function mountToolbar() {
  document.body.innerHTML = `
    <div class="excalidraw">
      <div class="App-toolbar">
        <div class="Stack Stack_horizontal">
          <button data-testid="toolbar-selection"></button>
          <button data-testid="toolbar-eraser" class="eraser"></button>
          <div class="App-toolbar__divider"></div>
          <button class="App-toolbar__extra-tools-trigger"></button>
        </div>
      </div>
    </div>
  `
}

describe('on-page Draw overlay toolbar', () => {
  it('appends overlay icons after the eraser extra-tools control', () => {
    mountToolbar()
    const host = ensureOverlayToolbarMount()
    const row = findToolbarToolsRow()
    expect(host).toBeTruthy()
    expect(row?.lastElementChild).toBe(host)
    expect(host?.previousElementSibling?.classList.contains('App-toolbar__extra-tools-trigger')).toBe(true)
    expect(ensureOverlayToolbarMount()).toBe(host)
  })

  it('does nothing until Excalidraw’s toolbar exists', () => {
    document.body.innerHTML = '<div class="excalidraw"></div>'
    expect(findToolbarToolsRow()).toBeNull()
    expect(ensureOverlayToolbarMount()).toBeNull()
  })

  it('mounts a page-level hit layer over the Excalidraw board for recording tools', () => {
    mountToolbar()
    const hit = ensureRecorderHitMount()
    expect(hit).toBeTruthy()
    expect(hit?.className).toBe('one-panel-draw-recorder-hit')
    expect(document.querySelector('.excalidraw')?.contains(hit)).toBe(true)
    expect(ensureRecorderHitMount()).toBe(hit)
    removeRecorderHitMount()
    expect(document.querySelector('.one-panel-draw-recorder-hit')).toBeNull()
  })

  it('hides Excalidraw zoom and help while recording at 100%', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/draw.css'), 'utf8')
    expect(css).toContain('.one-panel-draw-canvas--recording .zoom-actions')
    expect(css).toContain('.one-panel-draw-canvas--recording .help-icon')
    expect(css).toContain('.one-panel-draw-canvas--recording .HintViewer')
  })
})
