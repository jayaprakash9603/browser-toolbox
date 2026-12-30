import { makeIssue, pointerFromSegments, type MindMapIssue } from './errors'
import { newId } from './factory'
import { LIMITS } from './limits'
import type {
  RawDocument,
  RawLink,
  RawRelation,
  RawStyle,
  RawTask,
  RawTopic,
  RawImage,
} from './schema'
import {
  FORMAT_ID,
  SCHEMA_VERSION,
  type MindMapDocument,
  type MindMapRelation,
  type MindMapStyle,
  type MindMapTask,
  type MindMapTopic,
} from './types'

const TOPIC_KEYS = new Set([
  'id',
  'text',
  'children',
  'notes',
  'task',
  'icons',
  'tags',
  'link',
  'image',
  'style',
  'collapsed',
  'extensions',
])
const TASK_KEYS = new Set(['status', 'progress', 'priority', 'due'])
const LINK_KEYS = new Set(['url', 'topic'])
const IMAGE_KEYS = new Set(['src', 'width', 'height'])
const STYLE_KEYS = new Set(['fill', 'color', 'fontWeight', 'fontSize'])
const RELATION_KEYS = new Set(['id', 'from', 'to', 'label', 'arrows', 'dash', 'extensions'])
const DOCUMENT_KEYS = new Set([
  'format',
  'schemaVersion',
  'title',
  'layout',
  'theme',
  'root',
  'relations',
  'extensions',
])

/** Control characters and bidi overrides. Single-line labels reject all of them. */
// The control-character ranges are the point of these patterns, so the lint rule is disabled for them.
// eslint-disable-next-line no-control-regex
const UNSAFE_LINE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/
/** Notes keep tabs and newlines. */
// eslint-disable-next-line no-control-regex
const UNSAFE_BLOCK = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/

interface Context {
  issues: MindMapIssue[]
  ids: Set<string>
  topicIds: Set<string>
  topicCount: number
  topicLimitReported: boolean
  linkRefs: Array<{ path: string; target: string }>
  relationRefs: Array<{ path: string; target: string }>
}

function pathOf(segments: readonly (string | number)[]): string {
  return pointerFromSegments(segments)
}

function checkSafe(
  value: string,
  segments: readonly (string | number)[],
  ctx: Context,
  block = false,
): void {
  const pattern = block ? UNSAFE_BLOCK : UNSAFE_LINE
  if (pattern.test(value)) {
    ctx.issues.push(
      makeIssue(
        'INVALID_TYPE',
        pathOf(segments),
        'text contains control or bidirectional override characters',
        {
          hint: 'Remove invisible control characters.',
        },
      ),
    )
  }
}

/** Reports unknown keys as warnings and keeps their values under `sink` (no silent drop). */
function collectUnknown(
  raw: Record<string, unknown>,
  known: Set<string>,
  segments: readonly (string | number)[],
  sink: Record<string, unknown>,
  prefix: string,
  ctx: Context,
): void {
  for (const key of Object.keys(raw)) {
    if (known.has(key)) continue
    ctx.issues.push(
      makeIssue(
        'UNKNOWN_KEY',
        pathOf([...segments, key]),
        `unknown key "${prefix}${key}" kept under extensions`,
      ),
    )
    sink[`${prefix}${key}`] = raw[key]
  }
}

function resolveTopicId(
  id: string | undefined,
  segments: readonly (string | number)[],
  ctx: Context,
): string {
  if (id === undefined) {
    let generated = newId('t')
    while (ctx.ids.has(generated)) generated = newId('t')
    ctx.ids.add(generated)
    ctx.topicIds.add(generated)
    return generated
  }
  if (ctx.ids.has(id)) {
    ctx.issues.push(
      makeIssue('DUPLICATE_ID', pathOf([...segments, 'id']), `id "${id}" is used more than once`),
    )
  }
  ctx.ids.add(id)
  ctx.topicIds.add(id)
  return id
}

function normalizeTask(
  raw: RawTask,
  segments: readonly (string | number)[],
  sink: Record<string, unknown>,
  ctx: Context,
): MindMapTask {
  collectUnknown(raw, TASK_KEYS, segments, sink, 'task.', ctx)
  const task: MindMapTask = { status: raw.status }
  if (raw.progress !== undefined) task.progress = raw.progress
  if (raw.priority !== undefined) task.priority = raw.priority
  if (raw.due !== undefined) task.due = raw.due
  return task
}

function normalizeLink(
  raw: RawLink,
  segments: readonly (string | number)[],
  sink: Record<string, unknown>,
  ctx: Context,
): { url: string } | { topic: string } {
  collectUnknown(raw, LINK_KEYS, segments, sink, 'link.', ctx)
  if (raw.topic !== undefined) {
    ctx.linkRefs.push({ path: pathOf([...segments, 'topic']), target: raw.topic })
    return { topic: raw.topic }
  }
  return { url: raw.url ?? '' }
}

function normalizeStyle(
  raw: RawStyle,
  segments: readonly (string | number)[],
  sink: Record<string, unknown>,
  ctx: Context,
): MindMapStyle {
  collectUnknown(raw, STYLE_KEYS, segments, sink, 'style.', ctx)
  const style: MindMapStyle = {}
  if (raw.fill !== undefined) style.fill = raw.fill
  if (raw.color !== undefined) style.color = raw.color
  if (raw.fontWeight !== undefined) style.fontWeight = raw.fontWeight
  if (raw.fontSize !== undefined) style.fontSize = raw.fontSize
  return style
}

function normalizeImage(
  raw: RawImage,
  segments: readonly (string | number)[],
  sink: Record<string, unknown>,
  ctx: Context,
) {
  collectUnknown(raw, IMAGE_KEYS, segments, sink, 'image.', ctx)
  const image: { src: string; width?: number; height?: number } = { src: raw.src }
  if (raw.width !== undefined) image.width = raw.width
  if (raw.height !== undefined) image.height = raw.height
  return image
}

function normalizeTopic(
  raw: RawTopic,
  segments: readonly (string | number)[],
  depth: number,
  ctx: Context,
): MindMapTopic {
  if (depth > LIMITS.maxDepth) {
    ctx.issues.push(
      makeIssue(
        'LIMIT_EXCEEDED',
        pathOf(segments),
        `nesting is deeper than ${LIMITS.maxDepth} levels`,
      ),
    )
  }
  ctx.topicCount += 1
  if (ctx.topicCount > LIMITS.maxTopics && !ctx.topicLimitReported) {
    ctx.topicLimitReported = true
    ctx.issues.push(
      makeIssue('LIMIT_EXCEEDED', pathOf(segments), `more than ${LIMITS.maxTopics} topics`),
    )
  }

  const extensions: Record<string, unknown> = raw.extensions ? { ...raw.extensions } : {}
  collectUnknown(raw, TOPIC_KEYS, segments, extensions, '', ctx)

  const text = raw.text.trim()
  checkSafe(raw.text, [...segments, 'text'], ctx)
  if (text === '') {
    ctx.issues.push(
      makeIssue('OUT_OF_RANGE', pathOf([...segments, 'text']), 'text must not be blank'),
    )
  }

  const topic: MindMapTopic = {
    id: resolveTopicId(raw.id, segments, ctx),
    text,
    children: [],
  }

  if (raw.notes !== undefined) {
    checkSafe(raw.notes, [...segments, 'notes'], ctx, true)
    topic.notes = raw.notes
  }
  if (raw.task !== undefined)
    topic.task = normalizeTask(raw.task, [...segments, 'task'], extensions, ctx)
  if (raw.icons !== undefined) topic.icons = [...raw.icons]
  if (raw.tags !== undefined) {
    topic.tags = raw.tags.map((tag, index) => {
      checkSafe(tag, [...segments, 'tags', index], ctx)
      return tag.trim()
    })
  }
  if (raw.link !== undefined)
    topic.link = normalizeLink(raw.link, [...segments, 'link'], extensions, ctx)
  if (raw.image !== undefined)
    topic.image = normalizeImage(raw.image, [...segments, 'image'], extensions, ctx)
  if (raw.style !== undefined)
    topic.style = normalizeStyle(raw.style, [...segments, 'style'], extensions, ctx)
  if (raw.collapsed !== undefined) topic.collapsed = raw.collapsed
  if (raw.children) {
    topic.children = raw.children.map((child, index) =>
      normalizeTopic(child, [...segments, 'children', index], depth + 1, ctx),
    )
  }
  if (Object.keys(extensions).length > 0) topic.extensions = extensions
  return topic
}

function normalizeRelation(raw: RawRelation, index: number, ctx: Context): MindMapRelation {
  const segments = ['relations', index]
  const extensions: Record<string, unknown> = raw.extensions ? { ...raw.extensions } : {}
  collectUnknown(raw, RELATION_KEYS, segments, extensions, '', ctx)

  let id = raw.id
  if (id === undefined) {
    id = newId('rel')
    while (ctx.ids.has(id)) id = newId('rel')
  } else if (ctx.ids.has(id)) {
    ctx.issues.push(
      makeIssue('DUPLICATE_ID', pathOf([...segments, 'id']), `id "${id}" is used more than once`),
    )
  }
  ctx.ids.add(id)

  ctx.relationRefs.push({ path: pathOf([...segments, 'from']), target: raw.from })
  ctx.relationRefs.push({ path: pathOf([...segments, 'to']), target: raw.to })

  const relation: MindMapRelation = {
    id,
    from: raw.from,
    to: raw.to,
    arrows: raw.arrows ?? 'end',
    dash: raw.dash ?? 'solid',
  }
  if (raw.label !== undefined) {
    checkSafe(raw.label, [...segments, 'label'], ctx)
    relation.label = raw.label
  }
  if (Object.keys(extensions).length > 0) relation.extensions = extensions
  return relation
}

/** Builds the canonical document from a validated raw document. Returns issues; callers decide if they block. */
export function normalizeDocument(raw: RawDocument): {
  document: MindMapDocument
  issues: MindMapIssue[]
} {
  const ctx: Context = {
    issues: [],
    ids: new Set(),
    topicIds: new Set(),
    topicCount: 0,
    topicLimitReported: false,
    linkRefs: [],
    relationRefs: [],
  }

  const root = normalizeTopic(raw.root, ['root'], 0, ctx)
  const relations = (raw.relations ?? []).map((relation, index) =>
    normalizeRelation(relation, index, ctx),
  )

  for (const ref of ctx.linkRefs) {
    if (!ctx.topicIds.has(ref.target)) {
      ctx.issues.push(
        makeIssue('UNKNOWN_REF', ref.path, `link points to unknown topic "${ref.target}"`),
      )
    }
  }
  for (const ref of ctx.relationRefs) {
    if (!ctx.topicIds.has(ref.target)) {
      ctx.issues.push(
        makeIssue('UNKNOWN_REF', ref.path, `relation points to unknown topic "${ref.target}"`),
      )
    }
  }

  const extensions: Record<string, unknown> = raw.extensions ? { ...raw.extensions } : {}
  collectUnknown(raw, DOCUMENT_KEYS, [], extensions, '', ctx)

  const title = (raw.title ?? root.text).trim()
  checkSafe(title, ['title'], ctx)

  return {
    document: {
      format: FORMAT_ID,
      schemaVersion: SCHEMA_VERSION,
      title,
      layout: raw.layout ?? 'side',
      theme: raw.theme ?? 'light',
      root,
      relations,
      extensions,
    },
    issues: ctx.issues,
  }
}
