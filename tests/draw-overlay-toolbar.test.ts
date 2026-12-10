import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  DRAW_DOTTED_CANVAS_KEY,
  DRAW_PAGE_MOVABLE_TOOLBAR_KEY,
  pageDrawToolbarIsMovable,
  readDrawDottedCanvas,
  readPageDrawMovableToolbar,
  writeDrawDottedCanvas,
  writePageDrawMovableToolbar,
} from '@/core/draw/pageDrawSettings'
import {
  applyToolbarIslandPosition,
  clampToolbarIslandPos,
  clearToolbarIslandPosition,
  ensureOverlayToolbarMount,
  ensureRecorderHitMount,
  ensureToolbarGripMount,
  findToolbarIsland,
  findToolbarToolsRow,
  removeRecorderHitMount,
  removeToolbarGripMount,
  restoreToolbarIslandLayout,
} from '@/tools/design/draw/overlayToolbarMount'

import { resetChromeMockStorage } from './setup'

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

  it('hides zoom and help on the see-through overlay, and keeps shortcuts in the menu', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/draw.css'), 'utf8')
    expect(css).not.toContain('.one-panel-draw-canvas--overlay .undo-redo-buttons')
    expect(css).not.toContain('.one-panel-draw-canvas--recording .zoom-actions')
    expect(css).not.toContain('.one-panel-draw-canvas--recording .help-icon')
    expect(css).toContain('.one-panel-draw-canvas--see-through .zoom-actions')
    expect(css).toContain('.one-panel-draw-canvas--see-through .help-icon')
    expect(css).toContain('.one-panel-draw-canvas--see-through .undo-redo-buttons')
    expect(css).toContain('.one-panel-draw-canvas--see-through .App-menu_top')
    expect(css).toContain('.one-panel-draw-canvas--see-through .default-sidebar-trigger')
    expect(css).toContain('.one-panel-draw-canvas--see-through .App-toolbar__extra-tools-trigger')
    expect(css).toContain('.one-panel-draw-canvas--see-through .App-toolbar__extra-tools-dropdown')
    expect(css).toContain('.one-panel-draw-canvas--page-pinned .zoom-actions')
    expect(css).not.toContain(
      '.one-panel-draw-canvas--recording.one-panel-draw-canvas--see-through .undo-redo-buttons',
    )
    expect(css).toContain('color-scheme: none !important')
    expect(css).toContain('.one-panel-draw-canvas--toolbar-collapsed')
    expect(css).toContain('width: max-content !important')
    expect(css).toContain('min-width: 0 !important')
    const canvas = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/DrawCanvas.tsx'), 'utf8')
    expect(canvas).toContain('<MainMenu.DefaultItems.Help />')
    expect(canvas).not.toContain('{recording ? null : <MainMenu.DefaultItems.Help />}')
    expect(canvas).toContain('{overlay && seeThrough ? (')
    expect(canvas).toContain('<MainMenu />')
    expect(canvas).toContain('canvasMenu={overlayCanvasMenu}')
    const entry = readFileSync(resolve(process.cwd(), 'src/draw-page/overlay-entry.tsx'), 'utf8')
    expect(entry).toContain("get('recording') === '1'")
    expect(entry).toContain("get('seeThrough') === '1'")
    expect(entry).toContain("postToPageDrawHost('ready')")
    expect(entry).toContain('one-panel-page-draw-see-through')
    expect(entry).toContain("colorScheme = 'none'")
    const overlayHtml = readFileSync(resolve(process.cwd(), 'page-draw.html'), 'utf8')
    expect(overlayHtml).toContain('recording=1')
    expect(overlayHtml).toContain('(?:recording|seeThrough)=1')
    expect(overlayHtml).toContain('one-panel-page-draw-see-through')
    expect(overlayHtml.indexOf('one-panel-page-draw-see-through')).toBeLessThan(overlayHtml.indexOf('background: transparent'))
    expect(css).toContain('html.one-panel-page-draw-see-through .one-panel-draw-overlay')
  })

  it('prepends a move handle on the Excalidraw island', () => {
    mountToolbar()
    const grip = ensureToolbarGripMount()
    const row = findToolbarToolsRow()
    const island = findToolbarIsland()
    expect(grip).toBeTruthy()
    expect(row?.firstElementChild).toBe(grip)
    expect(island?.classList.contains('App-toolbar')).toBe(true)
    expect(ensureToolbarGripMount()).toBe(grip)
    applyToolbarIslandPosition(island!, { left: 24, top: 40 })
    expect(island?.style.position).toBe('fixed')
    expect(island?.style.left).toBe('24px')
    expect(island?.style.top).toBe('40px')
    expect(clampToolbarIslandPos(island!, -40, -20)).toEqual({ left: 8, top: 8 })
  })

  it('restores Excalidraw’s default toolbar layout when the island is not movable', () => {
    mountToolbar()
    const island = findToolbarIsland()
    ensureToolbarGripMount()
    applyToolbarIslandPosition(island!, { left: 24, top: 40 })
    restoreToolbarIslandLayout()
    expect(island?.hasAttribute('data-one-panel-toolbar-island')).toBe(false)
    expect(island?.style.position).toBe('')
    expect(island?.style.left).toBe('')
    expect(document.querySelector('.one-panel-draw-toolbar-grip')).toBeNull()
    clearToolbarIslandPosition()
    removeToolbarGripMount()
  })

  it('keeps on-page Draw fixed unless recording or the movable setting is on', () => {
    expect(pageDrawToolbarIsMovable(false, false)).toBe(false)
    expect(pageDrawToolbarIsMovable(true, false)).toBe(true)
    expect(pageDrawToolbarIsMovable(false, true)).toBe(true)
    const overlay = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/OverlayToolbar.tsx'), 'utf8')
    expect(overlay).toContain('usePageDrawMovableToolbar')
    expect(overlay).toContain('pageDrawToolbarIsMovable')
    expect(overlay).toContain('{movable ? <ToolbarGrip /> : null}')
    expect(overlay).toContain('OverlayMoreMenu')
    expect(overlay).toContain('canvasMenu')
    expect(overlay).toContain("t('draw.loadFromFile')")
    expect(overlay).toContain("t('draw.saveTo')")
    expect(overlay).toContain("t('draw.exportImage')")
    expect(overlay).toContain("t('draw.findOnCanvas')")
    expect(overlay).toContain("t('draw.help')")
    expect(overlay).toContain("t('draw.resetCanvas')")
    expect(overlay).toContain('{recordingActive || (seeThrough && canvasMenu) ? (')
    expect(overlay).toContain("t('draw.library')")
    expect(overlay).toContain("t('draw.openTab')")
    expect(overlay).toContain("t('draw.clickPage')")
    expect(overlay).toContain("t('draw.closeOverlay')")
    expect(overlay).toContain('MoreVerticalIcon')
    expect(overlay).toContain('one-panel-draw-overlay-menu')
    expect(overlay).toContain('createPortal')
    expect(overlay).toContain('{seeThrough && onClickPage && !recordingActive ? (')
    expect(overlay).toContain("label={t('draw.clickPage')}")
    expect(overlay).toContain("label={t('draw.closeOverlay')}")
    expect(overlay).not.toContain("id: 'page'")
    expect(overlay).toContain("t('draw.rec.restart')")
    expect(overlay).toContain("type: 'RECORDER_RESTART'")
    expect(overlay).not.toContain("t('draw.rec.region')")
    expect(overlay).not.toContain("t('draw.rec.text')")
    expect(overlay).not.toContain("t('draw.rec.pointer')")
    expect(overlay).not.toContain("t('draw.rec.eraser')")
    expect(overlay).not.toContain("t('draw.rec.pen')")
    expect(overlay).not.toContain("t('draw.rec.stamp')")
    expect(overlay).not.toContain("t('draw.rec.blur')")
    expect(overlay).toContain('one-panel-draw-toolbar-cursors')
    expect(overlay).not.toContain("op: 'addText'")
    expect(overlay).toContain('recordingMenu')
    expect(overlay).toContain("t('draw.rec.micMute')")
    expect(overlay).toContain("t('draw.rec.micUnmute')")
    expect(overlay).toContain("t('draw.rec.camera')")
    expect(overlay).toContain('RECORDER_SET_MIC_MUTED')
    expect(overlay).toContain("op: 'webcam'")
    const recControlsStart = overlay.indexOf('function RecordingControls')
    const recControlsEnd = overlay.indexOf('export function OverlayToolbar')
    const recControls = overlay.slice(recControlsStart, recControlsEnd)
    expect(recControls).not.toContain("t('draw.rec.micMute')")
    expect(recControls).not.toContain("t('draw.rec.camera')")
    const moreMenuStart = overlay.indexOf('function OverlayMoreMenu')
    const moreMenu = overlay.slice(moreMenuStart, recControlsStart)
    expect(moreMenu).toContain("t('draw.rec.micMute')")
    expect(moreMenu).toContain("t('draw.rec.camera')")
    const overlayPage = readFileSync(resolve(process.cwd(), 'src/draw-page/PageDrawOverlay.tsx'), 'utf8')
    expect(overlayPage).toContain('recording ? undefined')
    const tool = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/Tool.tsx'), 'utf8')
    expect(tool).toContain('draw.movableToolbar')
    const settings = readFileSync(resolve(process.cwd(), 'src/app/pages/settings/DrawSettingsSection.tsx'), 'utf8')
    expect(settings).toContain('drawMovableToolbar')
    expect(settings).toContain('drawDottedCanvas')
  })

  it('offers an optional Excaliself-style dotted canvas', async () => {
    resetChromeMockStorage()
    expect(DRAW_DOTTED_CANVAS_KEY).toBe('drawDottedCanvas')
    expect(await readDrawDottedCanvas()).toBe(false)
    await writeDrawDottedCanvas(true)
    expect(await readDrawDottedCanvas()).toBe(true)
    const css = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/draw.css'), 'utf8')
    expect(css).toContain('.one-panel-draw-canvas--dotted')
    expect(css).toContain('#f7f4ee')
    expect(css).toContain('radial-gradient')
    const canvas = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/DrawCanvas.tsx'), 'utf8')
    expect(canvas).toContain("t('draw.dottedCanvas')")
    expect(canvas).toContain('one-panel-draw-canvas--dotted')
    expect(canvas).toContain("viewBackgroundColor: 'transparent'")
    expect(canvas).toContain('--one-panel-dot-paper')
    expect(canvas).toContain('gridModeEnabled')
    expect(canvas).toContain('disabled={gridModeEnabled}')
    expect(canvas).toContain('selected={dottedCanvas}')
    expect(canvas).not.toContain('void setDottedCanvas(false)')
    expect(canvas).toContain('pageDrawGridModeEnabled')
    expect(canvas).toContain('lockingGridRef')
    expect(canvas).toContain('onOpenLibrary=')
    expect(canvas).toContain('openLibraryMenu: true')
    expect(canvas).toContain('onSelect={onClickPage}')
    expect(canvas).toContain('overlay && recording ? null : onClickPage')
    expect(canvas).toContain('onSelect={onCloseOverlay}')
    expect(canvas).toContain('overlay && seeThrough')
    expect(canvas).not.toContain('TopLeftPortal')
    const cssHide = readFileSync(resolve(process.cwd(), 'src/tools/design/draw/draw.css'), 'utf8')
    expect(cssHide).not.toContain('.one-panel-draw-canvas--overlay .sidebar-trigger')
    expect(cssHide).toContain('.layer-ui__wrapper__footer-center:not(:has(.App-toolbar[data-one-panel-toolbar-island]))')
    expect(cssHide).toContain('.one-panel-draw-overlay-menu')
    expect(cssHide).toContain('.one-panel-draw-overlay-menu__item')
    expect(cssHide).toContain('.one-panel-draw-toolbar-cursors')
    expect(cssHide).toContain('.one-panel-draw-rec-flyout')
    expect(cssHide).toContain('.one-panel-draw-rec-note')
  })

  it('stores the movable toolbar setting off by default', async () => {
    resetChromeMockStorage()
    expect(DRAW_PAGE_MOVABLE_TOOLBAR_KEY).toBe('drawPageMovableToolbar')
    expect(await readPageDrawMovableToolbar()).toBe(false)
    await writePageDrawMovableToolbar(true)
    expect(await readPageDrawMovableToolbar()).toBe(true)
    await writePageDrawMovableToolbar(false)
    expect(await readPageDrawMovableToolbar()).toBe(false)
  })
})
