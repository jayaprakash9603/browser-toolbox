import type { MindMapTopic } from './types'

/** Number of topics in the subtree, including `topic` itself. */
export function countSubtree(topic: MindMapTopic): number {
  return 1 + topic.children.reduce((total, child) => total + countSubtree(child), 0)
}

/** True when a topic carries anything beyond its text, so deleting it would lose user content. */
export function topicHasContent(topic: MindMapTopic): boolean {
  return Boolean(
    (topic.notes && topic.notes.trim() !== '') ||
    topic.task ||
    (topic.icons && topic.icons.length > 0) ||
    (topic.tags && topic.tags.length > 0) ||
    topic.link ||
    topic.image ||
    topic.style,
  )
}

/** True when deleting the subtree would remove more than one topic or any authored content. */
export function subtreeHasContent(topic: MindMapTopic): boolean {
  if (topicHasContent(topic)) return true
  return topic.children.some(subtreeHasContent)
}
