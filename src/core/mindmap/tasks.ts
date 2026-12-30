import type { MindMapTaskStatus, MindMapTopic } from './types'

export interface TaskRollup {
  total: number
  todo: number
  doing: number
  done: number
  blocked: number
  /** done / total, 0 when the subtree has no tasks. */
  progress: number
}

/** Counts tasks in a topic and all of its descendants. */
export function summarizeTasks(topic: MindMapTopic): TaskRollup {
  const counts: Record<MindMapTaskStatus, number> = { todo: 0, doing: 0, done: 0, blocked: 0 }
  const visit = (node: MindMapTopic) => {
    if (node.task) counts[node.task.status] += 1
    node.children.forEach(visit)
  }
  visit(topic)
  const total = counts.todo + counts.doing + counts.done + counts.blocked
  return { total, ...counts, progress: total === 0 ? 0 : counts.done / total }
}

/** Finds a topic by id in the subtree rooted at `root`. */
export function findTopicById(root: MindMapTopic, id: string): MindMapTopic | undefined {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findTopicById(child, id)
    if (found) return found
  }
  return undefined
}
