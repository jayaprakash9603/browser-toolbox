/**
 * Reads and patches the selected topic through the engine's own `reshapeNode`, which fires the
 * `operation` event the editor already autosaves on. Structural types only, so this file compiles
 * against both the app stub and the vendored engine.
 */
import { BT_META_KEY, type EngineNode, type TopicMeta } from './adapter'

export interface TopicElement extends HTMLElement {
  nodeObj: EngineNode
}

export interface TopicPatchHost {
  reshapeNode(tpc: TopicElement, patch: Partial<EngineNode> & { metadata?: unknown }): unknown
}

export interface TopicPatch {
  note?: string
  /** Shallow merge into metadata.bt. An explicit `undefined` clears that field. */
  meta?: Partial<TopicMeta>
}

export function selectedTopicElement(host: { currentNodes: unknown[] }): TopicElement | undefined {
  const first = host.currentNodes[0] as Partial<TopicElement> | undefined
  return first && first.nodeObj ? (first as TopicElement) : undefined
}

export function readTopicMeta(node: EngineNode): TopicMeta {
  const meta = (node.metadata as Record<string, unknown> | undefined)?.[BT_META_KEY]
  return meta && typeof meta === 'object' ? (meta as TopicMeta) : {}
}

/** Drops undefined-valued keys so cleared fields really disappear from the stored JSON. */
function withoutUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as Partial<T>
}

export function patchTopic(host: TopicPatchHost, el: TopicElement, patch: TopicPatch): void {
  const current = el.nodeObj
  const metadata = { ...((current.metadata as Record<string, unknown> | undefined) ?? {}) }
  const nextMeta = patch.meta
    ? { ...readTopicMeta(current), ...patch.meta }
    : readTopicMeta(current)
  metadata[BT_META_KEY] = withoutUndefined(nextMeta)
  host.reshapeNode(el, {
    note: patch.note !== undefined ? patch.note : current.note,
    metadata,
  })
}
