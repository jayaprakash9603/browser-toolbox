import type { MindMapDocument, MindMapRelation, MindMapTopic } from './types'

export type DiffKind = 'added' | 'removed' | 'changed'

export interface DiffItem {
  kind: DiffKind
  scope: 'topic' | 'relation' | 'map'
  label: string
  detail?: string
}

interface Flat {
  topic: MindMapTopic
  parentId: string | null
}

function flattenTopics(root: MindMapTopic): Map<string, Flat> {
  const out = new Map<string, Flat>()
  const visit = (topic: MindMapTopic, parentId: string | null) => {
    out.set(topic.id, { topic, parentId })
    topic.children.forEach((child) => visit(child, topic.id))
  }
  visit(root, null)
  return out
}

/** A topic's own fields, without its children, so a child edit is not reported on its parent. */
function ownShape(topic: MindMapTopic): string {
  return JSON.stringify({ ...topic, children: undefined })
}

function short(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function describeRelation(relation: MindMapRelation): string {
  return relation.label ? `"${short(relation.label, 40)}"` : `${relation.from} → ${relation.to}`
}

/**
 * Human-readable differences between two maps, for the compare view. Topics are matched by id, so
 * a moved topic shows as a change with a "moved" detail, not as a delete plus an add.
 */
export function diffDocuments(before: MindMapDocument, after: MindMapDocument): DiffItem[] {
  const items: DiffItem[] = []

  if (before.title !== after.title) {
    items.push({
      kind: 'changed',
      scope: 'map',
      label: 'Title',
      detail: `${short(before.title)} → ${short(after.title)}`,
    })
  }
  if (before.layout !== after.layout) {
    items.push({
      kind: 'changed',
      scope: 'map',
      label: 'Layout',
      detail: `${before.layout} → ${after.layout}`,
    })
  }
  if (before.theme !== after.theme) {
    items.push({
      kind: 'changed',
      scope: 'map',
      label: 'Theme',
      detail: `${before.theme} → ${after.theme}`,
    })
  }

  const beforeTopics = flattenTopics(before.root)
  const afterTopics = flattenTopics(after.root)
  for (const [id, entry] of afterTopics) {
    const previous = beforeTopics.get(id)
    if (!previous) {
      items.push({ kind: 'added', scope: 'topic', label: short(entry.topic.text) })
      continue
    }
    const changes: string[] = []
    if (previous.parentId !== entry.parentId) changes.push('moved')
    if (ownShape(previous.topic) !== ownShape(entry.topic)) {
      if (previous.topic.text !== entry.topic.text) changes.push('text')
      if (previous.topic.notes !== entry.topic.notes) changes.push('notes')
      if (JSON.stringify(previous.topic.task) !== JSON.stringify(entry.topic.task))
        changes.push('task')
      if (JSON.stringify(previous.topic.icons) !== JSON.stringify(entry.topic.icons))
        changes.push('icons')
      if (JSON.stringify(previous.topic.tags) !== JSON.stringify(entry.topic.tags))
        changes.push('tags')
      if (JSON.stringify(previous.topic.link) !== JSON.stringify(entry.topic.link))
        changes.push('link')
      if (JSON.stringify(previous.topic.image) !== JSON.stringify(entry.topic.image))
        changes.push('image')
      if (JSON.stringify(previous.topic.style) !== JSON.stringify(entry.topic.style))
        changes.push('style')
      if (previous.topic.collapsed !== entry.topic.collapsed) changes.push('collapsed')
      if (changes.length === 0) changes.push('other fields')
    }
    if (changes.length > 0) {
      items.push({
        kind: 'changed',
        scope: 'topic',
        label: short(entry.topic.text),
        detail: changes.join(', '),
      })
    }
  }
  for (const [id, entry] of beforeTopics) {
    if (!afterTopics.has(id))
      items.push({ kind: 'removed', scope: 'topic', label: short(entry.topic.text) })
  }

  const beforeRelations = new Map(before.relations.map((relation) => [relation.id, relation]))
  const afterRelations = new Map(after.relations.map((relation) => [relation.id, relation]))
  for (const [id, relation] of afterRelations) {
    const previous = beforeRelations.get(id)
    if (!previous)
      items.push({ kind: 'added', scope: 'relation', label: describeRelation(relation) })
    else if (JSON.stringify(previous) !== JSON.stringify(relation)) {
      items.push({ kind: 'changed', scope: 'relation', label: describeRelation(relation) })
    }
  }
  for (const [id, relation] of beforeRelations) {
    if (!afterRelations.has(id))
      items.push({ kind: 'removed', scope: 'relation', label: describeRelation(relation) })
  }

  return items
}
