/**
 * Thin host wrapper around the vendored Mind Elixir engine. The editor layers toolbar, status, and
 * autosave on top. All map text reaches the DOM through the engine's textContent paths; the raw HTML
 * options (`markdown`, `dangerouslySetInnerHTML`) stay off.
 */
import MindElixir from '@mindelixir'

import { parseMindMapText, type MindMapDocument } from '@/core/mindmap'

import { documentToEngineData, engineDataToDocument, type EngineData } from './adapter'
import { buildKeypressOverrides } from './keymap'
import { MAX_UNDO_STEPS, trimUndoStack } from './history'
import { findTopicElement } from './navigate'
import { subBranchPath } from './subBranch'
import { routeBlockedArrows, type RoutableArrow } from './arrowRouting'

export interface EngineHandle {
  readonly instance: MindElixir
  /** Replaces the map with `document`. Resolves once the engine has rendered. */
  load(document: MindMapDocument): Promise<void>
  /** Reads the current engine state back into a document, keeping fields the engine does not own from `base`. */
  read(base: MindMapDocument): MindMapDocument
  destroy(): void
  /** Runs `fn` without the one-level-at-a-time fold, for Expand all, which must open every level. */
  quietly(fn: () => void): void
}

interface ExpandEvent {
  name?: string
  target?: OperationNode
  silent?: boolean
}

interface OperationNode {
  id: string
  expanded?: boolean
  children?: OperationNode[]
}

/** Folds each direct child that has children of its own, so only one level opens per click. */
function foldDirectChildren(instance: MindElixir, node: OperationNode): void {
  for (const child of node.children ?? []) {
    if (!child.children?.length || child.expanded === false) continue
    const el = findTopicElement({ map: instance.map }, child.id)
    if (el) instance.expandNode(el as never, false, { silent: true })
  }
}

/** Only data: image URLs may render. Remote URLs would leak and break offline use. */
export function blockRemoteImages(url: string): string {
  return url.startsWith('data:image/') ? url : ''
}

export function createEngine(
  el: HTMLElement,
  options: { editable?: boolean; onChange?: () => void } = {},
): EngineHandle {
  const instance = new MindElixir({
    el,
    editable: options.editable ?? true,
    contextMenu: false,
    toolBar: false,
    keypress: buildKeypressOverrides(),
    imageProxy: blockRemoteImages,
    allowUndo: true,
  })
  // The engine resets `generateSubBranch` from the theme on every changeTheme (construction, refresh,
  // compact toggle), so the host re-applies its connector geometry after each one.
  const engine = instance as unknown as {
    changeTheme: (theme: unknown, shouldRefresh?: boolean) => void
    generateSubBranch: unknown
  }
  const engineChangeTheme = engine.changeTheme.bind(instance)
  engine.changeTheme = (theme, shouldRefresh) => {
    engineChangeTheme(theme, shouldRefresh)
    engine.generateSubBranch = subBranchPath
  }
  engine.generateSubBranch = subBranchPath

  // Opening a branch shows its direct children only. Each child that has children of its own opens
  // when the user opens it, one level at a time. This runs before the change listeners below, so the
  // autosave that follows the parent's expand already sees the folded children.
  let quietDepth = 0
  instance.bus.addListener('operation', (raw?: unknown) => {
    const event = raw as ExpandEvent | undefined
    if (quietDepth > 0 || event?.name !== 'expandNode' || event.silent || !event.target) return
    foldDirectChildren(instance, event.target)
  })

  // Relation arrows are redrawn after every layout. When one crosses a topic it does not connect,
  // its control points move sideways so the curve passes beside that topic instead.
  const routed = instance as unknown as {
    nodes: HTMLElement
    arrows: RoutableArrow[]
    renderArrow: () => void
  }
  instance.bus.addListener('linkDiv', () => {
    const changed = routeBlockedArrows({
      nodes: routed.nodes,
      arrows: routed.arrows ?? [],
      findTopic: (id) =>
        (findTopicElement({ map: instance.map }, id) as HTMLElement | undefined) ?? null,
      topics: () => [...instance.map.querySelectorAll<HTMLElement>('.me-tpc')],
    })
    if (changed) routed.renderArrow()
  })

  instance.bus.addListener('operation', () => trimUndoStack(instance.historyStack, MAX_UNDO_STEPS))
  if (options.onChange) {
    const onChange = options.onChange
    instance.bus.addListener('operation', onChange)
    instance.bus.addListener('changeDirection', onChange)
  }

  return {
    instance,
    quietly(fn) {
      quietDepth += 1
      try {
        fn()
      } finally {
        quietDepth -= 1
      }
    },
    async load(document) {
      // Round-trip through the validator so the engine never receives a document the parser would reject.
      const check = parseMindMapText(JSON.stringify(document), { format: 'json' })
      if (!check.ok) throw new Error('Refusing to render an invalid mind map.')
      await instance.init(documentToEngineData(check.document))
    },
    read(base) {
      // getData() returns a superset (arrows, summaries, groups, meta). The adapter reads only the
      // fields it owns, so the structural cast is safe. Anything else is ignored on purpose.
      return engineDataToDocument(instance.getData() as unknown as EngineData, base)
    },
    destroy() {
      instance.destroy()
    },
  }
}
