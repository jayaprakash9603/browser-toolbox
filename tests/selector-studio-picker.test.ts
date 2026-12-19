import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cancelPicker, isPickerActive, startPicker } from '@/chrome/content/elementPicker'
import type { LetXPathBundle } from '@/core/engines/selector-studio/letxpathTypes'

const PICK_KEY = 'toolbox.pickedElement'

interface PickedRecord {
  snapshot?: { tag: string; attributes: Record<string, string>; letxpath?: LetXPathBundle }
}

/** The pick is stored after the LetXPath engine loads, so wait for the write instead of a fixed tick. */
function readPicked(): Promise<PickedRecord> {
  return vi.waitFor(
    async () => {
      const stored = (await chrome.storage.session.get(PICK_KEY)) as Record<string, PickedRecord | undefined>
      const picked = stored[PICK_KEY]
      if (!picked) throw new Error('pick not stored yet')
      return picked
    },
    { timeout: 5000 },
  )
}

describe('selector-studio element picker', () => {
  beforeEach(async () => {
    await chrome.storage.session.clear()
    await chrome.storage.local.clear()
  })

  afterEach(() => {
    cancelPicker()
    document.body.innerHTML = ''
    document.body.style.cursor = ''
    document.getElementById('toolbox-element-picker-overlay')?.remove()
    document.getElementById('toolbox-element-picker-label')?.remove()
  })

  it('enters crosshair mode with overlay elements', () => {
    document.body.innerHTML = '<button id="go">Go</button>'
    startPicker()
    expect(isPickerActive()).toBe(true)
    expect(document.body.style.cursor).toBe('crosshair')
    expect(document.getElementById('toolbox-element-picker-overlay')).toBeTruthy()
    expect(document.getElementById('toolbox-element-picker-label')).toBeTruthy()
  })

  it('persists a captured snapshot with LetXPath locators when the user clicks an element', async () => {
    document.body.innerHTML = '<form><button id="go" data-testid="submit">Submit</button></form>'
    startPicker()
    const button = document.getElementById('go')!
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(isPickerActive()).toBe(false)
    const picked = await readPicked()
    expect(picked?.snapshot?.tag).toBe('button')
    expect(picked?.snapshot?.attributes['data-testid']).toBe('submit')
    expect(picked?.snapshot?.letxpath?.locators.some((locator) => locator.attribute === 'data-testid')).toBe(true)
  })

  it('stores a pick from inside a shadow tree without a LetXPath bundle', async () => {
    document.body.innerHTML = '<div id="host"></div>'
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' })
    root.innerHTML = '<span id="inner">inside</span>'
    startPicker()
    const inner = root.getElementById('inner')!
    inner.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }))
    const picked = await readPicked()
    expect(picked?.snapshot?.tag).toBe('span')
    expect(picked?.snapshot?.letxpath).toBeUndefined()
  })

  it('cancels on Escape without writing storage', async () => {
    document.body.innerHTML = '<button>Go</button>'
    startPicker()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(isPickerActive()).toBe(false)
    const stored = await chrome.storage.session.get(PICK_KEY)
    expect(stored[PICK_KEY]).toBeUndefined()
  })

  it('updates hover label on mousemove', () => {
    document.body.innerHTML = '<button id="hover" class="primary">Go</button>'
    startPicker()
    const button = document.getElementById('hover')!
    button.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    const label = document.getElementById('toolbox-element-picker-label')
    expect(label?.textContent).toContain('button#hover')
  })
})