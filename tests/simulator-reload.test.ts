import { consumeReloadHotkey, isReloadHotkey } from '../src/simulator-host/reloadHotkey'

function key(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init)
}

describe('simulator reload hotkeys', () => {
  it('treats F5 and Ctrl/Cmd+R as reload', () => {
    expect(isReloadHotkey(key({ key: 'F5' }))).toBe(true)
    expect(isReloadHotkey(key({ key: 'r', ctrlKey: true }))).toBe(true)
    expect(isReloadHotkey(key({ key: 'R', metaKey: true }))).toBe(true)
    expect(isReloadHotkey(key({ key: 'r' }))).toBe(false)
    expect(isReloadHotkey(key({ key: 'l', ctrlKey: true }))).toBe(false)
  })

  it('prevents the browser default so the host tab does not refresh', () => {
    const event = key({ key: 'F5', cancelable: true })
    expect(consumeReloadHotkey(event)).toBe(true)
    expect(event.defaultPrevented).toBe(true)
  })
})
