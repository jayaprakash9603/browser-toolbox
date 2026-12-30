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

export interface EngineHandle {
  readonly instance: MindElixir
  /** Replaces the map with `document`. Resolves once the engine has rendered. */
  load(document: MindMapDocument): Promise<void>
  /** Reads the current engine state back into a document, keeping fields the engine does not own from `base`. */
  read(base: MindMapDocument): MindMapDocument
  destroy(): void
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

  // Listeners run after the engine's own history listener (registered in its constructor), so the
  // journal already holds the newest entry when the cap is applied.
  instance.bus.addListener('operation', () => trimUndoStack(instance.historyStack, MAX_UNDO_STEPS))
  if (options.onChange) {
    const onChange = options.onChange
    instance.bus.addListener('operation', onChange)
    instance.bus.addListener('changeDirection', onChange)
  }

  return {
    instance,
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
