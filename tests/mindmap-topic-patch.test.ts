import { describe, expect, it } from 'vitest'

import {
  patchTopic,
  readTopicMeta,
  selectedTopicElement,
  type TopicElement,
} from '@/mindmap-host/topicPatch'
import type { EngineNode } from '@/mindmap-host/adapter'

function fakeElement(nodeObj: EngineNode): TopicElement {
  return { nodeObj } as unknown as TopicElement
}

describe('patchTopic', () => {
  it('merges metadata.bt and keeps the note when none is given', () => {
    const el = fakeElement({
      id: 'a',
      topic: 'A',
      note: 'keep me',
      metadata: { other: 1, bt: { tags: ['x'], task: { status: 'todo' } } },
    })
    const calls: unknown[] = []
    patchTopic({ reshapeNode: (target, patch) => calls.push({ target, patch }) }, el, {
      meta: { task: { status: 'done' } },
    })
    expect(calls).toHaveLength(1)
    const patch = (calls[0] as { patch: { note: string; metadata: Record<string, unknown> } }).patch
    expect(patch.note).toBe('keep me')
    expect(patch.metadata).toEqual({ other: 1, bt: { tags: ['x'], task: { status: 'done' } } })
  })

  it('removes fields set to undefined so they do not persist', () => {
    const el = fakeElement({
      id: 'a',
      topic: 'A',
      metadata: { bt: { link: { url: 'https://a.test' }, tags: ['x'] } },
    })
    let stored: unknown
    patchTopic({ reshapeNode: (_target, patch) => (stored = patch) }, el, {
      meta: { link: undefined },
    })
    const bt = (stored as { metadata: { bt: Record<string, unknown> } }).metadata.bt
    expect(Object.keys(bt)).toEqual(['tags'])
    expect(JSON.parse(JSON.stringify(bt))).toEqual({ tags: ['x'] })
  })

  it('replaces the note when one is given', () => {
    const el = fakeElement({ id: 'a', topic: 'A', note: 'old' })
    let stored: unknown
    patchTopic({ reshapeNode: (_target, patch) => (stored = patch) }, el, { note: 'new' })
    expect((stored as { note: string }).note).toBe('new')
  })
})

describe('selection helpers', () => {
  it('returns the first selected topic element only when it has a node', () => {
    const el = fakeElement({ id: 'a', topic: 'A' })
    expect(selectedTopicElement({ currentNodes: [el] })).toBe(el)
    expect(selectedTopicElement({ currentNodes: [{}] })).toBeUndefined()
    expect(selectedTopicElement({ currentNodes: [] })).toBeUndefined()
  })

  it('reads metadata.bt defensively', () => {
    expect(readTopicMeta({ id: 'a', topic: 'A' })).toEqual({})
    expect(readTopicMeta({ id: 'a', topic: 'A', metadata: { bt: 'bad' } })).toEqual({})
    expect(readTopicMeta({ id: 'a', topic: 'A', metadata: { bt: { icons: ['star'] } } })).toEqual({
      icons: ['star'],
    })
  })
})
