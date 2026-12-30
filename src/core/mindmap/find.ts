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

/** Ids of topics that have children and are folded (collapsed), in outline order. */
export function collapsedTopicIds(root: MindMapTopic): string[] {
  const ids: string[] = []
  const visit = (topic: MindMapTopic) => {
    if (topic.collapsed === true && topic.children.length > 0) ids.push(topic.id)
    topic.children.forEach(visit)
  }
  visit(root)
  return ids
}

/**
 * The outline rows a reader should see: every row except those under a folded topic. `items` must
 * be in depth-first order, as `flattenOutline` returns them.
 */
export function visibleOutline(
  items: readonly OutlineItem[],
  collapsed: ReadonlySet<string>,
): OutlineItem[] {
  const visible: OutlineItem[] = []
  let hiddenBelowDepth: number | null = null
  for (const item of items) {
    if (hiddenBelowDepth !== null) {
      if (item.depth > hiddenBelowDepth) continue
      hiddenBelowDepth = null
    }
    visible.push(item)
    if (collapsed.has(item.id)) hiddenBelowDepth = item.depth
  }
  return visible
}

/** True when `candidateId` is `ancestorId` or sits anywhere below it. Used to block moving a topic into itself. */
export function isSameOrDescendant(
  root: MindMapTopic,
  ancestorId: string,
  candidateId: string,
): boolean {
  const ancestor = findTopicInTree(root, ancestorId)
  if (!ancestor) return false
  return findTopicInTree(ancestor, candidateId) !== undefined
}

/**
 * The sibling directly above or below a topic, as a move target. Null for the root and for the
 * first or last child.
 */
export function adjacentMoveTarget(
  root: MindMapTopic,
  id: string,
  direction: 'up' | 'down',
): { id: string; position: 'before' | 'after' } | null {
  const parent = findParentOf(root, id)
  if (!parent) return null
  const index = parent.children.findIndex((child) => child.id === id)
  if (direction === 'up') {
    const previous = parent.children[index - 1]
    return previous ? { id: previous.id, position: 'before' } : null
  }
  const next = parent.children[index + 1]
  return next ? { id: next.id, position: 'after' } : null
}

function findTopicInTree(root: MindMapTopic, id: string): MindMapTopic | undefined {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findTopicInTree(child, id)
    if (found) return found
  }
  return undefined
}

function findParentOf(root: MindMapTopic, id: string): MindMapTopic | undefined {
  for (const child of root.children) {
    if (child.id === id) return root
    const found = findParentOf(child, id)
    if (found) return found
  }
  return undefined
}

/** Moves a match index by one step, wrapping at both ends. Returns -1 when there are no matches. */
export function nextMatchIndex(current: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return -1
  if (current < 0 || current >= count) return delta > 0 ? 0 : count - 1
  return (current + delta + count) % count
}
