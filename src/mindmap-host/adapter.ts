/**
 * Pure conversion between the canonical MindMapDocument and Mind Elixir's NodeObj tree.
 *
 * Ownership rules (keep them in sync with docs/mind-map/decisions.md):
 * - Engine-owned fields are read back from the engine: `topic` (text), `note` (notes), `expanded`
 *   (collapsed), `children`, and `id`.
 * - Everything the engine cannot represent safely (task, icons as ids, tags, link, image,
 *   style, unknown keys) is stored once in `metadata.bt` and read back from there.
 * - `parent` is never read or written. `dangerouslySetInnerHTML`, `markdown`, and any other engine
 *   field not listed here are dropped on the way in, so raw HTML never reaches the DOM.
 *
 * This module has no DOM or engine runtime import (type-only), so it runs in Node tests.
 */
import { iconEmoji } from '@/core/mindmap/icons'
import type {
  MindMapDocument,
  MindMapLayout,
  MindMapStyle,
  MindMapTask,
  MindMapTopic,
  MindMapLink,
  MindMapImage,
  MindMapDashStyle,
  MindMapRelation,
} from '@/core/mindmap/types'

/**
 * Structural subset of the engine's NodeObj and MindElixirData (vendor/mind-elixir/src/types/index.ts).
 * Kept local so the app typecheck never loads the vendored engine. engine.ts checks compatibility.
 */
export interface EngineNode {
  id: string
  topic: string
  expanded?: boolean
  children?: EngineNode[]
  note?: string
  icons?: string[]
  tags?: string[]
  hyperLink?: string
  style?: Partial<{ background: string; color: string; fontWeight: string; fontSize: string }>
  metadata?: unknown
}

/** Structural subset of the engine's Arrow (vendor/mind-elixir/src/arrow.ts). */
export interface EngineArrow {
  id: string
  label: string
  from: string
  to: string
  bidirectional?: boolean
  style?: { strokeDasharray?: string }
}

export interface EngineData {
  nodeData: EngineNode
  direction?: 0 | 1 | 2 | 3
  arrows?: EngineArrow[]
}

/** Relation dash style to the SVG dash array the engine draws. `none` is a solid line. */
export const DASH_TO_SVG: Readonly<Record<MindMapDashStyle, string>> = {
  solid: 'none',
  dashed: '8,4',
  dotted: '2,4',
}

/** Reverse mapping. An absent dash array is what the engine draws by default, a dashed line. */
export function svgToDash(value: string | undefined): MindMapDashStyle {
  if (value === 'none') return 'solid'
  if (value === '2,4') return 'dotted'
  return 'dashed'
}

export function relationToArrow(relation: MindMapRelation): EngineArrow {
  return {
    id: relation.id,
    label: relation.label ?? '',
    from: relation.from,
    to: relation.to,
    bidirectional: relation.arrows === 'both',
    style: { strokeDasharray: DASH_TO_SVG[relation.dash] },
  }
}

/** Reads an engine arrow into a relation. Extensions come from the base relation with the same id. */
export function arrowToRelation(arrow: EngineArrow, base?: MindMapRelation): MindMapRelation {
  return {
    id: arrow.id,
    from: arrow.from,
    to: arrow.to,
    ...(arrow.label ? { label: arrow.label } : {}),
    arrows: arrow.bidirectional ? 'both' : 'end',
    dash: svgToDash(arrow.style?.strokeDasharray),
    ...(base?.extensions ? { extensions: base.extensions } : {}),
  }
}

export const BT_META_KEY = 'bt'

/** Fields kept in metadata.bt. Mirrors the canonical topic shape minus the engine-owned fields. */
export interface TopicMeta {
  task?: MindMapTask
  icons?: string[]
  tags?: string[]
  link?: MindMapLink
  image?: MindMapImage
  style?: MindMapStyle
  extensions?: Record<string, unknown>
}

/** Engine direction constants (vendor/mind-elixir/src/const.ts). */
export const ENGINE_DIRECTION = { LEFT: 0, RIGHT: 1, SIDE: 2, DOWN: 3 } as const

const LAYOUT_TO_DIRECTION: Record<MindMapLayout, 0 | 1 | 2 | 3> = {
  left: ENGINE_DIRECTION.LEFT,
  right: ENGINE_DIRECTION.RIGHT,
  side: ENGINE_DIRECTION.SIDE,
  down: ENGINE_DIRECTION.DOWN,
}

export function layoutFromDirection(direction: number | undefined): MindMapLayout | undefined {
  switch (direction) {
    case ENGINE_DIRECTION.LEFT:
      return 'left'
    case ENGINE_DIRECTION.RIGHT:
      return 'right'
    case ENGINE_DIRECTION.SIDE:
      return 'side'
    case ENGINE_DIRECTION.DOWN:
      return 'down'
    default:
      return undefined
  }
}

function topicMeta(topic: MindMapTopic): TopicMeta | undefined {
  const meta: TopicMeta = {}
  if (topic.task) meta.task = topic.task
  if (topic.icons) meta.icons = [...topic.icons]
  if (topic.tags) meta.tags = [...topic.tags]
  if (topic.link) meta.link = topic.link
  if (topic.image) meta.image = topic.image
  if (topic.style) meta.style = topic.style
  if (topic.extensions && Object.keys(topic.extensions).length > 0)
    meta.extensions = topic.extensions
  return Object.keys(meta).length > 0 ? meta : undefined
}

function engineStyle(style: MindMapStyle | undefined): EngineNode['style'] | undefined {
  if (!style) return undefined
  const out: NonNullable<EngineNode['style']> = {}
  if (style.fill) out.background = style.fill
  if (style.color) out.color = style.color
  if (style.fontWeight) out.fontWeight = String(style.fontWeight)
  if (style.fontSize) out.fontSize = `${style.fontSize}px`
  return Object.keys(out).length > 0 ? out : undefined
}

export function topicToNode(topic: MindMapTopic): EngineNode {
  const node: EngineNode = {
    id: topic.id,
    topic: topic.text,
    expanded: topic.collapsed !== true,
    children: topic.children.map(topicToNode),
  }
  if (topic.notes !== undefined) node.note = topic.notes
  if (topic.icons && topic.icons.length > 0) {
    node.icons = topic.icons.map((id) => iconEmoji(id) ?? '')
  }
  if (topic.tags && topic.tags.length > 0) node.tags = [...topic.tags]
  if (topic.link && 'url' in topic.link) node.hyperLink = topic.link.url
  const style = engineStyle(topic.style)
  if (style) node.style = style
  const meta = topicMeta(topic)
  if (meta) node.metadata = { [BT_META_KEY]: meta }
  return node
}

function readMeta(node: EngineNode): TopicMeta {
  const metadata = node.metadata as Record<string, unknown> | undefined
  const bt = metadata?.[BT_META_KEY]
  return bt && typeof bt === 'object' ? (bt as TopicMeta) : {}
}

export function nodeToTopic(node: EngineNode): MindMapTopic {
  const meta = readMeta(node)
  const topic: MindMapTopic = {
    id: node.id,
    text: node.topic,
    children: (node.children ?? []).map(nodeToTopic),
  }
  if (node.note !== undefined) topic.notes = node.note
  if (node.expanded === false) topic.collapsed = true
  if (meta.task) topic.task = meta.task
  if (meta.icons) topic.icons = [...meta.icons]
  if (meta.tags) topic.tags = [...meta.tags]
  if (meta.link) topic.link = meta.link
  if (meta.image) topic.image = meta.image
  if (meta.style) topic.style = meta.style
  if (meta.extensions) topic.extensions = meta.extensions
  return topic
}

/** Builds the data the engine's `init()` accepts. */
export function documentToEngineData(document: MindMapDocument): EngineData {
  return {
    nodeData: topicToNode(document.root),
    direction: LAYOUT_TO_DIRECTION[document.layout ?? 'side'],
    arrows: document.relations.map(relationToArrow),
  }
}

function collectTopicIds(topic: MindMapTopic, ids: Set<string>): Set<string> {
  ids.add(topic.id)
  topic.children.forEach((child) => collectTopicIds(child, ids))
  return ids
}

/**
 * Rebuilds a document from engine data. `base` supplies the fields the engine does not own
 * (title, theme, relations, extensions). Pass the result through parseMindMapText before saving.
 */
export function engineDataToDocument(data: EngineData, base: MindMapDocument): MindMapDocument {
  const root = nodeToTopic(data.nodeData)
  const ids = collectTopicIds(root, new Set())
  const baseById = new Map(base.relations.map((relation) => [relation.id, relation]))
  // A relation whose endpoint was deleted is dropped here, so the saved document always passes validation.
  // Without an arrows field the engine has nothing to report, so the base relations stand.
  const fromEngine = data.arrows
    ? data.arrows.map((arrow) => arrowToRelation(arrow, baseById.get(arrow.id)))
    : base.relations
  const relations = fromEngine.filter((relation) => ids.has(relation.from) && ids.has(relation.to))
  return {
    ...base,
    layout: layoutFromDirection(data.direction) ?? base.layout,
    root,
    relations,
  }
}
