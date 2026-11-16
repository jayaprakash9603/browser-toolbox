import { describe, expect, it } from 'vitest'

import { ensureOverlayToolbarMount, findToolbarToolsRow } from '@/tools/design/draw/overlayToolbarMount'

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
})
