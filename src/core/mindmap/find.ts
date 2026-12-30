import type { MindMapTopic } from './types'

export interface OutlineItem {
  id: string
  text: string
  depth: number
  childCount: number
}

/** Depth-first outline in visual order. Collapsed branches are included; the outline is a full index. */
export function flattenOutline(root: MindMapTopic): OutlineItem[] {
  const items: OutlineItem[] = []
  const visit = (topic: MindMapTopic, depth: number) => {
    items.push({ id: topic.id, text: topic.text, depth, childCount: topic.children.length })
    topic.children.forEach((child) => visit(child, depth + 1))
  }
  visit(root, 0)
  return items
}

/**
 * Topic ids whose text, notes, or tags contain `query` (case-insensitive, trimmed), in outline order.
 * An empty query matches nothing.
 */
export function findTopicMatches(root: MindMapTopic, query: string): string[] {
  const needle = query.trim().toLocaleLowerCase()
  if (needle === '') return []
  const matches: string[] = []
  const visit = (topic: MindMapTopic) => {
    const haystack = [topic.text, topic.notes ?? '', ...(topic.tags ?? [])]
      .join('\n')
      .toLocaleLowerCase()
    if (haystack.includes(needle)) matches.push(topic.id)
    topic.children.forEach(visit)
  }
  visit(root)
  return matches
}

/** Moves a match index by one step, wrapping at both ends. Returns -1 when there are no matches. */
export function nextMatchIndex(current: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return -1
  if (current < 0 || current >= count) return delta > 0 ? 0 : count - 1
  return (current + delta + count) % count
}
