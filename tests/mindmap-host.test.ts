import { describe, expect, it, vi } from 'vitest'

import { MAX_UNDO_STEPS, trimUndoStack } from '@/mindmap-host/history'
import { buildKeypressOverrides } from '@/mindmap-host/keymap'

describe('trimUndoStack', () => {
  it('keeps the newest entries and moves the index with them', () => {
    const stack = { entries: Array.from({ length: 12 }, (_, i) => i), index: 12 }
    expect(trimUndoStack(stack, 10)).toBe(2)
    expect(stack.entries).toEqual(Array.from({ length: 10 }, (_, i) => i + 2))
    expect(stack.index).toBe(10)
  })

  it('does nothing under the cap', () => {
    const stack = { entries: [1, 2, 3], index: 3 }
    expect(trimUndoStack(stack, 10)).toBe(0)
    expect(stack.entries).toEqual([1, 2, 3])
  })

  it('never drives the index below zero when undo has gone past the trimmed entries', () => {
    const stack = { entries: Array.from({ length: 5 }, (_, i) => i), index: 0 }
    trimUndoStack(stack, 2)
    expect(stack.index).toBe(0)
    expect(stack.entries).toEqual([3, 4])
  })

  it('is a no-op for an unexpected engine shape instead of corrupting it', () => {
    expect(trimUndoStack(undefined)).toBe(0)
    expect(trimUndoStack({ entries: 'nope', index: 1 })).toBe(0)
    expect(trimUndoStack({ entries: [1, 2, 3] })).toBe(0)
  })

  it('uses a generous default cap', () => {
    expect(MAX_UNDO_STEPS).toBeGreaterThanOrEqual(100)
  })
})

describe('buildKeypressOverrides', () => {
  it('replaces the Ctrl+K chord with a handler that does nothing', () => {
    const overrides = buildKeypressOverrides()
    const handler = overrides.k
    expect(typeof handler).toBe('function')
    const event = { ctrlKey: true, key: 'k', preventDefault: vi.fn() } as unknown as KeyboardEvent
    expect(() => handler(event)).not.toThrow()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })
})
