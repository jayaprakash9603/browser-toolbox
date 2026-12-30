import { describe, expect, it } from 'vitest'

import { findTopicMatches, flattenOutline, nextMatchIndex } from '@/core/mindmap/find'
import { mindMapPageUrl } from '@/core/mindmap/page'
import type { MindMapTopic } from '@/core/mindmap/types'
import { findTopicElement, focusTopic } from '@/mindmap-host/navigate'

const tree: MindMapTopic = {
  id: 'root',
  text: 'Launch',
  children: [
    {
      id: 'a',
      text: 'Design',
      children: [{ id: 'a1', text: 'Mockups', notes: 'Use the Figma kit', children: [] }],
    },
    { id: 'b', text: 'Marketing', tags: ['Q3'], children: [] },
  ],
}

describe('flattenOutline', () => {
  it('lists topics depth-first with depth and child counts', () => {
    expect(flattenOutline(tree)).toEqual([
      { id: 'root', text: 'Launch', depth: 0, childCount: 2 },
      { id: 'a', text: 'Design', depth: 1, childCount: 1 },
      { id: 'a1', text: 'Mockups', depth: 2, childCount: 0 },
      { id: 'b', text: 'Marketing', depth: 1, childCount: 0 },
    ])
  })
})

describe('findTopicMatches', () => {
  it('matches text, notes, and tags case-insensitively in outline order', () => {
    expect(findTopicMatches(tree, 'figma')).toEqual(['a1'])
    expect(findTopicMatches(tree, '  q3 ')).toEqual(['b'])
    expect(findTopicMatches(tree, 'a')).toEqual(['root', 'a1', 'b'])
  })

  it('returns nothing for an empty query', () => {
    expect(findTopicMatches(tree, '   ')).toEqual([])
  })
})

describe('nextMatchIndex', () => {
  it('wraps in both directions', () => {
    expect(nextMatchIndex(2, 1, 3)).toBe(0)
    expect(nextMatchIndex(0, -1, 3)).toBe(2)
    expect(nextMatchIndex(1, 1, 3)).toBe(2)
  })

  it('starts at the first or last match when nothing is active', () => {
    expect(nextMatchIndex(-1, 1, 3)).toBe(0)
    expect(nextMatchIndex(-1, -1, 3)).toBe(2)
  })

  it('returns -1 with no matches', () => {
    expect(nextMatchIndex(0, 1, 0)).toBe(-1)
  })
})

describe('deep links', () => {
  it('adds the topic parameter only when given', () => {
    expect(mindMapPageUrl('m1')).toBe('mindmap.html?id=m1')
    expect(mindMapPageUrl('m1', 't 2')).toBe('mindmap.html?id=m1&topic=t%202')
  })
})

describe('focusTopic', () => {
  function fakeMap(ids: string[]) {
    const elements = ids.map((id) => ({ nodeObj: { id } }))
    const map = {
      querySelectorAll: () => elements,
    } as unknown as HTMLElement
    return { map, elements }
  }

  it('selects and centers the matching topic element', () => {
    const { map, elements } = fakeMap(['x', 'y'])
    const selected: unknown[] = []
    const scrolled: unknown[] = []
    const host = {
      map,
      selectNode: (el: unknown) => selected.push(el),
      scrollIntoView: (el: unknown, center?: boolean) => scrolled.push([el, center]),
    }
    expect(focusTopic(host, 'y')).toBe(true)
    expect(selected).toEqual([elements[1]])
    expect(scrolled).toEqual([[elements[1], true]])
  })

  it('reports a missing topic without selecting anything', () => {
    const { map } = fakeMap(['x'])
    expect(findTopicElement({ map }, 'missing')).toBeUndefined()
    expect(
      focusTopic({ map, selectNode: () => undefined, scrollIntoView: () => undefined }, 'missing'),
    ).toBe(false)
  })
})
