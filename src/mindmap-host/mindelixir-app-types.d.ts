/**
 * Declaration of the Mind Elixir surface the app typechecks against.
 *
 * The full vendored engine is type-checked only by tsconfig.mindelixir.json, where `engine.ts` is
 * compiled against the real types. Loading the vendored sources into the app project would also pull
 * in upstream unused-declaration warnings that the app's strict flags reject, so tsconfig.app.json maps
 * `@mindelixir` here instead. Keep this file limited to members the editor calls.
 */
export default class MindElixir {
  constructor(options: { el: HTMLElement } & Record<string, unknown>)
  readonly bus: { addListener(name: string, fn: (event?: unknown) => void): void }
  reshapeNode(tpc: unknown, patch: object): unknown
  readonly map: HTMLElement
  readonly container: HTMLElement
  readonly isFocusMode: boolean
  currentArrow: { arrowObj?: unknown } | null
  createArrow(from: unknown, to: unknown, options?: object): void
  reshapeArrow(arrow: unknown, patch: object): void
  removeArrow(linkSvg?: unknown): void
  focusNode(tpc: unknown): void
  cancelFocus(): void
  editable: boolean
  selectNode(tpc: unknown, isNewNode?: boolean): void
  scrollIntoView(el: HTMLElement, forceCenter?: boolean): void
  readonly historyStack?: unknown
  currentNodes: unknown[]
  scaleVal: number
  scaleSensitivity: number
  init(data: unknown): Promise<void>
  getData(): unknown
  destroy(): void
  addChild(): void
  insertSibling(type: 'before' | 'after'): void
  removeNodes(nodes: unknown[]): Promise<void | undefined>
  expandNode(tpc: unknown, isExpand?: boolean, options?: { silent?: boolean }): void
  expandNodeAll(tpc: unknown, isExpand?: boolean): void
  moveNodesIn(from: unknown[], to: unknown): Promise<boolean | undefined>
  moveNodesBefore(from: unknown[], to: unknown): Promise<boolean | undefined>
  moveNodesAfter(from: unknown[], to: unknown): Promise<boolean | undefined>
  undo(): void
  redo(): void
  scale(value: number): void
  scaleFit(): void
  initSide(): void
  initRight(): void
  initLeft(): void
  initDown(): void
}
