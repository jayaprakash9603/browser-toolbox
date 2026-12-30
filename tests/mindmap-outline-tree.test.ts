import { describe, expect, it } from 'vitest'

import {
  adjacentMoveTarget,
  collapsedTopicIds,
  flattenOutline,
  isSameOrDescendant,
  visibleOutline,
} from '@/core/mindmap/find'
import type { MindMapTopic } from '@/core/mindmap/types'

const tree: MindMapTopic = {
  id: 'root',
  text: 'Root',
  children: [
    {
      id: 'a',
      text: 'A',
      collapsed: true,
      children: [
        { id: 'a1', text: 'A1', children: [{ id: 'a1x', text: 'A1x', children: [] }] },
        { id: 'a2', text: 'A2', children: [] },
      ],
    },
    { id: 'b', text: 'B', children: [{ id: 'b1', text: 'B1', children: [] }] },
    { id: 'c', text: 'C', children: [] },
  ],
}

describe('collapsedTopicIds', () => {
  it('lists folded topics that have children, in outline order', () => {
    expect(collapsedTopicIds(tree)).toEqual(['a'])
  })

  it('ignores folded leaves', () => {
    const leaf: MindMapTopic = { id: 'x', text: 'X', collapsed: true, children: [] }
    expect(collapsedTopicIds({ id: 'r', text: 'R', children: [leaf] })).toEqual([])
  })
})

describe('visibleOutline', () => {
  it('hides every row below a folded topic and keeps the rest', () => {
    const items = flattenOutline(tree)
    const visible = visibleOutline(items, new Set(['a'])).map((item) => item.id)
    expect(visible).toEqual(['root', 'a', 'b', 'b1', 'c'])
  })

  it('returns everything when nothing is folded', () => {
    const items = flattenOutline(tree)
    expect(visibleOutline(items, new Set())).toHaveLength(items.length)
  })

  it('hides nested rows under a folded ancestor even when a child is also folded', () => {
    const items = flattenOutline(tree)
    const visible = visibleOutline(items, new Set(['a', 'a1'])).map((item) => item.id)
    expect(visible).toEqual(['root', 'a', 'b', 'b1', 'c'])
  })
})

describe('isSameOrDescendant', () => {
  it('is true for the topic itself and anything below it', () => {
    expect(isSameOrDescendant(tree, 'a', 'a')).toBe(true)
    expect(isSameOrDescendant(tree, 'a', 'a1x')).toBe(true)
  })

  it('is false for siblings, ancestors and unknown ids', () => {
    expect(isSameOrDescendant(tree, 'a', 'b')).toBe(false)
    expect(isSameOrDescendant(tree, 'a1', 'a')).toBe(false)
    expect(isSameOrDescendant(tree, 'a', 'missing')).toBe(false)
  })
})

describe('adjacentMoveTarget', () => {
  it('moves before the previous sibling and after the next one', () => {
    expect(adjacentMoveTarget(tree, 'b', 'up')).toEqual({ id: 'a', position: 'before' })
    expect(adjacentMoveTarget(tree, 'b', 'down')).toEqual({ id: 'c', position: 'after' })
  })

  it('returns null at the edges and for the root', () => {
    expect(adjacentMoveTarget(tree, 'a', 'up')).toBeNull()
    expect(adjacentMoveTarget(tree, 'c', 'down')).toBeNull()
    expect(adjacentMoveTarget(tree, 'root', 'up')).toBeNull()
  })
})
