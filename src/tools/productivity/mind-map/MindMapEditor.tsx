import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  adjacentMoveTarget,
  collapsedTopicIds,
  findTopicById,
  countSubtree,
  findTopicMatches,
  flattenOutline,
  isSameOrDescendant,
  subtreeHasContent,
  type MindMapRelation,
  getMap,
  nextMatchIndex,
  type OutlineItem,
  MindMapStoreError,
  parseMindMapText,
  resolveAssetDataUri,
  saveMap,
  storeImageDataUri,
  summarizeTasks,
  type MindMapDocument,
  type MindMapLayout,
  type MindMapThemeId,
  type MindMapTopic,
} from '@/core/mindmap'
import { mindMapPageUrl } from '@/core/mindmap/page'
import {
  arrowToRelation,
  DASH_TO_SVG,
  relationToArrow,
  type EngineArrow,
} from '@/mindmap-host/adapter'
import { createEngine, type EngineHandle } from '@/mindmap-host/engine'
import {
  findTopicElement,
  focusTopic,
  startPresentation,
  type PresentationHost,
} from '@/mindmap-host/navigate'
import {
  patchTopic,
  readTopicMeta,
  selectedTopicElement,
  type TopicElement,
  type TopicPatch,
  type TopicPatchHost,
} from '@/mindmap-host/topicPatch'
import { useAutoSave, type SaveOutcome } from '@/shared/hooks/useAutoSave'
import { Button } from '@/shared/components/ui/button'

import { History, Layers, ListTree, Palette, Presentation, Search } from 'lucide-react'

import { parseRoadmapText, type RoadmapParseResult } from '@/core/roadmap/parse'
import { sampleForView } from '@/core/roadmap/samples'
import { ROADMAP_VIEWS, type RoadmapView } from '@/core/roadmap/types'
import { ExportMenu } from './components/ExportMenu'
import { RoadmapDialog, type RoadmapDialogState } from './roadmap/RoadmapDialog'
import { FindBar } from './components/FindBar'
import { ImportDialog } from './components/ImportDialog'
import { OutlinePanel } from './components/OutlinePanel'
import { OutlineResizeHandle } from './components/OutlineResizeHandle'
import { readOutlineWidth, writeOutlineWidth } from './outlineWidth'
import { StatusBar, type SaveState } from './components/StatusBar'
import { Toolbar, type ToolbarAction } from './components/Toolbar'
import { ConfirmDialog } from './components/ConfirmDialog'
import { TourCard } from './components/TourCard'
import { VersionsDialog } from './components/VersionsDialog'
import './mindmap.css'
import { MindMapSelect } from './components/MindMapSelect'
import { ZoomControls } from './components/ZoomControls'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import {
  CANVAS_BACKGROUNDS,
  MOTION_MODES,
  loadVisualSettings,
  saveVisualSettings,
  type VisualSettings,
} from './visualSettings'
import { cn } from '@/shared/utils/cn'
import { RelationPanel, type RelationPanelModel } from './components/RelationPanel'
import { TopicPanel, type TopicPanelModel } from './components/TopicPanel'

function countTopics(topic: MindMapTopic): number {
  return 1 + topic.children.reduce((total, child) => total + countTopics(child), 0)
}

type LoadState = { phase: 'loading' } | { phase: 'ready' } | { phase: 'error'; message: string }

type PendingDelete = { kind: 'topic'; count: number } | { kind: 'relation' }

/**
 * Full-tab editor for one stored map. Every engine change flows through the autosave hook into
 * `saveMap`, which checks the revision it read. A revision mismatch stops saving and asks the user
 * to reload, so two windows never overwrite each other silently.
 */
export function MindMapEditor({
  mapId,
  initialTopicId = null,
}: {
  mapId: string
  initialTopicId?: string | null
}) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<EngineHandle | null>(null)
  const baseRef = useRef<MindMapDocument | null>(null)
  const revRef = useRef(0)
  const selectedRef = useRef<TopicElement | null>(null)
  const changeRef = useRef<() => void>(() => undefined)
  const [load, setLoad] = useState<LoadState>({ phase: 'loading' })
  const [conflict, setConflict] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [topicCount, setTopicCount] = useState(0)
  const [layout, setLayout] = useState<MindMapLayout>('side')
  const [importOpen, setImportOpen] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [selection, setSelection] = useState<TopicPanelModel | null>(null)
  const [scale, setScale] = useState(1)

  // Radix portals (dialogs, menus, selects) mount on document.body, outside the editor's own
  // element. Scoping the simulator tokens to the document root keeps those popups in the same
  // style as the editor. The page's previous classes are restored when the editor unmounts.
  useEffect(() => {
    const root = document.documentElement
    const previous = {
      simulator: root.classList.contains('mindmap-simulator'),
      dark: root.classList.contains('dark'),
    }
    root.classList.add('mindmap-simulator')
    return () => {
      root.classList.toggle('mindmap-simulator', previous.simulator)
      root.classList.toggle('dark', previous.dark)
    }
  }, [])

  const [relation, setRelation] = useState<RelationPanelModel | null>(null)
  const [theme, setTheme] = useState<MindMapThemeId>('light')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])
  const [visual, setVisual] = useState<VisualSettings>(() => loadVisualSettings())
  const updateVisual = (patch: Partial<VisualSettings>) => {
    setVisual((current) => {
      const next = { ...current, ...patch }
      saveVisualSettings(next)
      return next
    })
  }
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [outline, setOutline] = useState<OutlineItem[]>([])
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [outlineWidth, setOutlineWidth] = useState<number>(() => readOutlineWidth())
  const resizeOutline = (width: number) => {
    setOutlineWidth(width)
    writeOutlineWidth(width)
  }
  const [roadmapDialog, setRoadmapDialog] = useState<RoadmapDialogState | null>(null)
  const roadmapFileRef = useRef<HTMLInputElement>(null)
  const openRoadmapSample = (view: RoadmapView) => {
    const sample = sampleForView(view)
    setRoadmapDialog(
      sample
        ? { roadmap: sample, view, errors: null }
        : { roadmap: null, view, errors: [{ path: '', message: t('roadmap.dialog.noSample') }] },
    )
  }
  const openRoadmapFile = async (file: File) => {
    let text: string
    try {
      text = await file.text()
    } catch {
      setRoadmapDialog({
        roadmap: null,
        view: 'timeline',
        errors: [{ path: '', message: t('roadmap.dialog.readError') }],
      })
      return
    }
    showRoadmapResult(parseRoadmapText(text))
  }
  const showRoadmapResult = (result: RoadmapParseResult) => {
    setRoadmapDialog(
      result.ok
        ? { roadmap: result.document, view: result.document.view, errors: null }
        : { roadmap: null, view: 'timeline', errors: result.errors },
    )
  }
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [matches, setMatches] = useState<string[]>([])
  const [matchIndex, setMatchIndex] = useState(-1)
  // Bumped after an import replaces the stored content, so the engine reloads from storage.
  const [reloadNonce, setReloadNonce] = useState(0)
  // Presentation (focus mode) renders one subtree, so saving and export must not read the engine then.
  const [presenting, setPresenting] = useState(false)
  const presentingRef = useRef(false)
  const shellRef = useRef<HTMLDivElement>(null)

  /** Leaves presentation by reloading from storage: unsaved presentation edits are discarded. */
  const exitPresentation = useCallback(() => {
    if (!presentingRef.current) return
    presentingRef.current = false
    setPresenting(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    setLoad({ phase: 'loading' })
    setReloadNonce((value) => value + 1)
  }, [])

  const handleSave = useCallback(
    async (document: MindMapDocument): Promise<SaveOutcome> => {
      const record = await saveMap(mapId, document, revRef.current)
      revRef.current = record.rev
      baseRef.current = document
      setSaveError(null)
      return 'saved'
    },
    [mapId],
  )

  const handleSaveError = useCallback((error: unknown) => {
    if (error instanceof MindMapStoreError && error.code === 'REV_CONFLICT') {
      setConflict(true)
      return
    }
    setSaveError(error instanceof Error ? error.message : String(error))
  }, [])

  const autosave = useAutoSave<MindMapDocument, MindMapDocument>({
    toPayload: (document) => document,
    getSignature: (document) => JSON.stringify(document),
    onSave: handleSave,
    onError: handleSaveError,
    skipInitialChange: true,
    paused: conflict || presenting || load.phase !== 'ready',
  })

  /** Rebuilds the side panel model from the selected engine node and the current document. */
  /** Mirrors the selected relationship arrow (if any) into the side panel. */
  const refreshRelation = useCallback(() => {
    const engine = engineRef.current
    const base = baseRef.current
    const arrow = engine?.instance.currentArrow?.arrowObj as EngineArrow | undefined
    if (!engine || !base || !arrow) {
      setRelation(null)
      return
    }
    const document = engine.read(base)
    const model = arrowToRelation(
      arrow,
      base.relations.find((item) => item.id === arrow.id),
    )
    setRelation({
      id: model.id,
      fromText: findTopicById(document.root, model.from)?.text ?? '',
      toText: findTopicById(document.root, model.to)?.text ?? '',
      label: model.label ?? '',
      arrows: model.arrows,
      dash: model.dash,
    })
  }, [])

  const refreshSelection = useCallback(() => {
    const engine = engineRef.current
    const base = baseRef.current
    const el = engine ? selectedTopicElement(engine.instance) : undefined
    selectedRef.current = el ?? null
    if (!engine || !base || !el) {
      setSelection(null)
      return
    }
    const document = engine.read(base)
    const inDocument = findTopicById(document.root, el.nodeObj.id)
    const rollup = summarizeTasks(inDocument ?? { id: el.nodeObj.id, text: '', children: [] })
    setSelection({
      id: el.nodeObj.id,
      text: el.nodeObj.topic,
      note: el.nodeObj.note ?? '',
      meta: readTopicMeta(el.nodeObj),
      rollup,
      imageUrl: null,
    })
  }, [])

  // The engine listener is created once, so it calls the latest handler through this ref.
  // The ref is written in an effect, never during render.
  const handleChange = autosave.handleChange
  useEffect(() => {
    changeRef.current = () => {
      const engine = engineRef.current
      const base = baseRef.current
      // While focus mode renders one subtree, engine changes are not map changes; ignore them.
      if (!engine || !base || engine.instance.isFocusMode) return
      const next = engine.read(base)
      setTopicCount(countTopics(next.root))
      setLayout(next.layout ?? 'side')
      setOutline(flattenOutline(next.root))
      setCollapsed(new Set(collapsedTopicIds(next.root)))
      handleChange(next)
      refreshSelection()
      refreshRelation()
    }
  }, [handleChange, refreshSelection, refreshRelation])

  useEffect(() => {
    let cancelled = false
    let engine: EngineHandle | null = null
    void (async () => {
      const record = await getMap(mapId)
      if (!record) {
        if (!cancelled) setLoad({ phase: 'error', message: t('mindmap.notFound') })
        return
      }
      const parsed = parseMindMapText(record.document, { format: 'json' })
      if (!parsed.ok) {
        if (!cancelled)
          setLoad({
            phase: 'error',
            message: t('mindmap.invalid', { message: parsed.errors[0]?.message ?? '' }),
          })
        return
      }
      if (cancelled || !containerRef.current) return
      revRef.current = record.rev
      baseRef.current = parsed.document
      engine = createEngine(containerRef.current, { onChange: () => changeRef.current() })
      engineRef.current = engine
      engine.instance.bus.addListener('selectNodes', () => refreshSelection())
      engine.instance.bus.addListener('unselectNodes', () => refreshSelection())
      engine.instance.bus.addListener('selectArrow', () => refreshRelation())
      engine.instance.bus.addListener('unselectArrow', () => setRelation(null))
      engine.instance.bus.addListener('scale', () =>
        setScale(engineRef.current?.instance.scaleVal ?? 1),
      )
      setScale(engine.instance.scaleVal)
      try {
        await engine.load(parsed.document)
      } catch (error) {
        if (!cancelled)
          setLoad({
            phase: 'error',
            message: error instanceof Error ? error.message : String(error),
          })
        return
      }
      if (cancelled) return
      setTopicCount(countTopics(parsed.document.root))
      setLayout(parsed.document.layout ?? 'side')
      setOutline(flattenOutline(parsed.document.root))
      setCollapsed(new Set(collapsedTopicIds(parsed.document.root)))
      setTheme(parsed.document.theme)
      setLoad({ phase: 'ready' })
      // Deep link: ?topic=<id> selects and centers that topic once the map is on screen.
      if (initialTopicId) focusTopic(engine.instance, initialTopicId)
    })()
    return () => {
      cancelled = true
      engine?.destroy()
      if (engineRef.current === engine) engineRef.current = null
      selectedRef.current = null
      setSelection(null)
    }
  }, [mapId, t, reloadNonce, refreshSelection, refreshRelation, initialTopicId])

  // Ctrl+F / Cmd+F opens find instead of the browser's page search.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setFindOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Leaving fullscreen (browser Esc or the Exit button) also leaves presentation.
  useEffect(() => {
    const onFullscreen = () => {
      if (!document.fullscreenElement) exitPresentation()
    }
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [exitPresentation])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && presentingRef.current) exitPresentation()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exitPresentation])

  // Save what is pending when the tab closes; the browser may not run the debounce timer.
  useEffect(() => {
    const flushOnHide = () => void autosave.flush()
    window.addEventListener('pagehide', flushOnHide)
    return () => window.removeEventListener('pagehide', flushOnHide)
    // flush is stable enough; the hook recreates it only when its own dependencies change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosave.flush])

  // Resolve the selected topic's image for preview. Asset references load from IndexedDB.
  const imageSrc = selection?.meta.image?.src ?? null
  const isAssetRef = imageSrc !== null && imageSrc.startsWith('asset:')
  const [resolvedAsset, setResolvedAsset] = useState<{ src: string; url: string | null } | null>(
    null,
  )
  useEffect(() => {
    if (!imageSrc || !isAssetRef) return
    let cancelled = false
    void resolveAssetDataUri(mapId, imageSrc).then((url) => {
      if (!cancelled) setResolvedAsset({ src: imageSrc, url: url ?? null })
    })
    return () => {
      cancelled = true
    }
  }, [imageSrc, isAssetRef, mapId])
  const imageUrl = !imageSrc
    ? null
    : isAssetRef
      ? resolvedAsset?.src === imageSrc
        ? resolvedAsset.url
        : null
      : imageSrc

  /** Deletes the selected topics at once, or asks first when that would lose content. */
  const requestTopicDelete = () => {
    const engine = engineRef.current
    const base = baseRef.current
    const instance = engine?.instance
    if (!engine || !base || !instance || instance.currentNodes.length === 0) return
    const ids = (instance.currentNodes as { nodeObj?: { id: string } }[])
      .map((node) => node.nodeObj?.id)
      .filter((id): id is string => Boolean(id))
    const document = engine.read(base)
    const topics = ids
      .map((id) => findTopicById(document.root, id))
      .filter((topic): topic is MindMapTopic => topic !== undefined)
    const count = topics.reduce((total, topic) => total + countSubtree(topic), 0)
    if (count > 1 || topics.some(subtreeHasContent)) {
      setPendingDelete({ kind: 'topic', count })
      return
    }
    void instance.removeNodes(instance.currentNodes)
  }

  const confirmDelete = () => {
    const instance = engineRef.current?.instance
    const pending = pendingDelete
    setPendingDelete(null)
    if (!instance || !pending) return
    if (pending.kind === 'topic') {
      if (instance.currentNodes.length > 0) void instance.removeNodes(instance.currentNodes)
    } else {
      instance.removeArrow()
    }
  }

  const handleThemeChange = (next: MindMapThemeId) => {
    const engine = engineRef.current
    const base = baseRef.current
    if (!engine || !base) return
    const document = { ...engine.read(base), theme: next }
    baseRef.current = document
    setTheme(next)
    handleChange(document)
  }

  const handleRelationPatch = (
    patch: Partial<Pick<MindMapRelation, 'label' | 'arrows' | 'dash'>>,
  ) => {
    const instance = engineRef.current?.instance
    const arrow = instance?.currentArrow?.arrowObj as EngineArrow | undefined
    if (!instance || !arrow) return
    const next = relationToArrow({ ...arrowToRelation(arrow), ...patch })
    instance.reshapeArrow(arrow, {
      label: next.label,
      bidirectional: next.bidirectional,
      style: { ...arrow.style, strokeDasharray: next.style?.strokeDasharray },
    })
    refreshRelation()
  }

  const handleAction = (action: ToolbarAction) => {
    const instance = engineRef.current?.instance
    if (!instance) return
    if (typeof action === 'object') {
      if (action.layout === 'down') instance.initDown()
      else if (action.layout === 'right') instance.initRight()
      else if (action.layout === 'left') instance.initLeft()
      else instance.initSide()
      return
    }
    switch (action) {
      case 'add-topic':
        instance.addChild()
        break
      case 'add-sibling':
        instance.insertSibling('after')
        break
      case 'relate': {
        // Two selected topics (Ctrl+click) make one relationship. Any other count does nothing.
        const nodes = instance.currentNodes as { nodeObj?: { id: string } }[]
        if (nodes.length === 2 && nodes[0].nodeObj && nodes[1].nodeObj) {
          instance.createArrow(nodes[0], nodes[1], {
            label: '',
            style: { strokeDasharray: DASH_TO_SVG.solid },
          })
        }
        break
      }
      case 'delete':
        requestTopicDelete()
        break
      case 'undo':
        instance.undo()
        break
      case 'redo':
        instance.redo()
        break
      case 'zoom-in':
        instance.scale(instance.scaleVal + instance.scaleSensitivity)
        break
      case 'zoom-out':
        instance.scale(instance.scaleVal - instance.scaleSensitivity)
        break
      case 'fit':
        instance.scaleFit()
        setScale(instance.scaleVal)
        break
      case 'reset-zoom':
        instance.scale(1)
        break
    }
  }

  const handlePatch = (patch: TopicPatch) => {
    const engine = engineRef.current
    const el = selectedRef.current
    if (!engine || !el) return
    patchTopic(engine.instance as unknown as TopicPatchHost, el, patch)
  }

  // ---- Outline: folding, renaming and moving go through the engine, so the canvas stays in step ----

  const engineTopic = (id: string) => {
    const instance = engineRef.current?.instance
    if (!instance) return null
    const el = findTopicElement(instance as unknown as { map: HTMLElement }, id)
    return el ? { instance, el } : null
  }

  const currentRoot = (): MindMapTopic | null => {
    const engine = engineRef.current
    const base = baseRef.current
    return engine && base ? engine.read(base).root : null
  }

  const setFolded = (id: string, fold: boolean) => {
    const found = engineTopic(id)
    if (!found) return
    found.instance.expandNode(found.el as never, !fold)
    changeRef.current()
  }

  const expandEverything = () => {
    const root = currentRoot()
    const found = root ? engineTopic(root.id) : null
    if (!found) return
    // Expand all opens every level at once, so it skips the one-level-at-a-time fold.
    const expandEvery = () => found.instance.expandNodeAll(found.el as never, true)
    const handle = engineRef.current
    if (handle) handle.quietly(expandEvery)
    else expandEvery()
    changeRef.current()
  }

  const collapseEverything = () => {
    const root = currentRoot()
    if (!root) return
    // Keep the first level visible and fold everything beneath it.
    for (const child of root.children) {
      const found = engineTopic(child.id)
      if (found) found.instance.expandNodeAll(found.el as never, false)
    }
    changeRef.current()
  }

  const renameTopic = (id: string, text: string) => {
    const found = engineTopic(id)
    if (!found) return
    void found.instance.reshapeNode(found.el as never, { topic: text })
  }

  const moveTopic = (id: string, target: { id: string; position: 'before' | 'after' | 'in' }) => {
    const root = currentRoot()
    const instance = engineRef.current?.instance
    if (!root || !instance) return
    // The root has no siblings, and a topic cannot move into its own subtree.
    if (target.id === root.id && target.position !== 'in') return
    if (isSameOrDescendant(root, id, target.id)) return
    const from = engineTopic(id)
    const to = engineTopic(target.id)
    if (!from || !to) return
    const fromList = [from.el as never]
    const toEl = to.el as never
    if (target.position === 'in') void instance.moveNodesIn(fromList, toEl)
    else if (target.position === 'before') void instance.moveNodesBefore(fromList, toEl)
    else void instance.moveNodesAfter(fromList, toEl)
  }

  const moveAdjacent = (id: string, direction: 'up' | 'down') => {
    const root = currentRoot()
    if (!root) return
    const target = adjacentMoveTarget(root, id, direction)
    if (target) moveTopic(id, target)
  }

  const canDropOutline = (dragId: string, targetId: string) => {
    const root = currentRoot()
    return root !== null && !isSameOrDescendant(root, dragId, targetId)
  }

  const handleImage = async (file: File) => {
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the image.'))
        reader.readAsDataURL(file)
      })
      const ref = await storeImageDataUri(mapId, dataUri)
      handlePatch({ meta: { image: { src: ref } } })
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    }
  }

  const saveState: SaveState = conflict
    ? 'conflict'
    : saveError
      ? 'error'
      : autosave.saving
        ? 'saving'
        : autosave.saved
          ? 'saved'
          : 'idle'

  if (load.phase === 'error') {
    return (
      <div role="alert" className="p-6 text-sm text-destructive">
        {load.message}
      </div>
    )
  }

  const controlsDisabled = load.phase !== 'ready' || conflict || presenting

  const enterPresentation = async () => {
    const engine = engineRef.current
    const base = baseRef.current
    if (!engine || !base || presentingRef.current) return
    // Save first: the engine reloads the map from storage when presentation ends.
    await autosave.flush()
    const el = selectedRef.current ?? findTopicElement(engine.instance, base.root.id)
    if (!el) return
    presentingRef.current = true
    setPresenting(true)
    startPresentation(engine.instance as unknown as PresentationHost, el)
    void shellRef.current?.requestFullscreen?.().catch(() => undefined)
  }

  const getDocument = (): MindMapDocument | null => {
    const engine = engineRef.current
    const base = baseRef.current
    return engine && base ? engine.read(base) : null
  }

  const openCreatedMap = (newMapId: string) => {
    void chrome.tabs.create({ url: mindMapPageUrl(newMapId) })
  }

  const focusById = (id: string) => {
    const instance = engineRef.current?.instance
    if (instance) focusTopic(instance, id)
  }

  const runFind = (query: string) => {
    setFindQuery(query)
    const document = getDocument()
    const found = document ? findTopicMatches(document.root, query) : []
    setMatches(found)
    setMatchIndex(found.length > 0 ? 0 : -1)
    if (found[0]) focusById(found[0])
  }

  const stepFind = (delta: 1 | -1) => {
    const next = nextMatchIndex(matchIndex, delta, matches.length)
    if (next < 0) return
    setMatchIndex(next)
    focusById(matches[next])
  }

  const closeFind = () => {
    setFindOpen(false)
    setFindQuery('')
    setMatches([])
    setMatchIndex(-1)
  }

  return (
    <div
      ref={shellRef}
      className={cn(
        'mindmap-simulator flex h-full min-h-0 flex-col bg-background',
        theme === 'dark' && 'dark',
      )}
    >
      <Toolbar
        disabled={controlsDisabled}
        layout={layout}
        onAction={handleAction}
        roadmapMenu={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('roadmap.menu.label')}
                title={t('roadmap.menu.label')}
                disabled={controlsDisabled}
              >
                <Layers className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {ROADMAP_VIEWS.map((view) => (
                <DropdownMenuItem key={view} onSelect={() => openRoadmapSample(view)}>
                  {t(`roadmap.view.${view}`)}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => roadmapFileRef.current?.click()}>
                {t('roadmap.menu.open')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
        trailing={
          <>
            <MindMapSelect
              id="mindmap-theme"
              ariaLabel={t('mindmap.theme.label')}
              value={theme}
              disabled={controlsDisabled}
              triggerClassName="w-24"
              options={[
                { value: 'light', label: t('mindmap.theme.light') },
                { value: 'dark', label: t('mindmap.theme.dark') },
              ]}
              onValueChange={(value) => handleThemeChange(value as MindMapThemeId)}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('mindmap.visual.open')}
                  title={t('mindmap.visual.open')}
                >
                  <Palette className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {CANVAS_BACKGROUNDS.map((option) => (
                  <DropdownMenuItem
                    key={option}
                    onSelect={() => updateVisual({ background: option })}
                  >
                    {visual.background === option ? '✓ ' : '   '}
                    {t(`mindmap.visual.bg.${option}`)}
                  </DropdownMenuItem>
                ))}
                {MOTION_MODES.map((option) => (
                  <DropdownMenuItem key={option} onSelect={() => updateVisual({ motion: option })}>
                    {visual.motion === option ? '✓ ' : '   '}
                    {t(`mindmap.visual.motion.${option}`)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('mindmap.present.start')}
              title={t('mindmap.present.start')}
              disabled={controlsDisabled}
              onClick={() => void enterPresentation()}
            >
              <Presentation className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('mindmap.find.open')}
              title={t('mindmap.find.open')}
              aria-pressed={findOpen}
              disabled={controlsDisabled}
              onClick={() => setFindOpen((value) => !value)}
            >
              <Search className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('mindmap.outline.toggle')}
              title={t('mindmap.outline.toggle')}
              aria-pressed={outlineOpen}
              disabled={controlsDisabled}
              onClick={() => setOutlineOpen((value) => !value)}
            >
              <ListTree className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={controlsDisabled}
              onClick={() => setImportOpen(true)}
            >
              {t('mindmap.io.import')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('mindmap.versions.open')}
              title={t('mindmap.versions.open')}
              disabled={controlsDisabled}
              onClick={() => setVersionsOpen(true)}
            >
              <History className="size-4" />
            </Button>
            <ExportMenu disabled={controlsDisabled} getDocument={getDocument} />
          </>
        }
      />
      <input
        ref={roadmapFileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void openRoadmapFile(file)
        }}
      />
      <RoadmapDialog
        state={roadmapDialog}
        onViewChange={(view) =>
          setRoadmapDialog((current) => (current ? { ...current, view } : current))
        }
        onOpenChange={(open) => {
          if (!open) setRoadmapDialog(null)
        }}
        onOpenFile={() => roadmapFileRef.current?.click()}
      />
      <ImportDialog
        open={importOpen}
        mapId={mapId}
        onOpenChange={setImportOpen}
        beforeApply={() => autosave.flush()}
        onRoadmap={showRoadmapResult}
        onReplaced={() => {
          setLoad({ phase: 'loading' })
          setReloadNonce((value) => value + 1)
        }}
        onCreated={openCreatedMap}
      />
      <VersionsDialog
        open={versionsOpen}
        mapId={mapId}
        onOpenChange={setVersionsOpen}
        beforeApply={() => autosave.flush()}
        onRestored={() => {
          setLoad({ phase: 'loading' })
          setReloadNonce((value) => value + 1)
        }}
      />
      {conflict ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b bg-destructive/10 px-3 py-2 text-sm"
        >
          <span>
            <strong>{t('mindmap.conflict.title')}</strong> {t('mindmap.conflict.body')}
          </span>
          <Button type="button" size="sm" onClick={() => window.location.reload()}>
            {t('mindmap.conflict.reload')}
          </Button>
        </div>
      ) : null}
      {saveError && !conflict ? (
        <div role="alert" className="border-b bg-destructive/10 px-3 py-2 text-sm">
          {t('mindmap.error.save', { message: saveError })}
        </div>
      ) : null}
      {presenting ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-b bg-primary/10 px-3 py-2 text-sm"
        >
          <span>{t('mindmap.present.banner')}</span>
          <Button type="button" size="sm" variant="outline" onClick={exitPresentation}>
            {t('mindmap.present.exit')}
          </Button>
        </div>
      ) : null}
      {findOpen ? (
        <FindBar
          query={findQuery}
          matchCount={matches.length}
          activeIndex={matchIndex}
          onQueryChange={runFind}
          onStep={stepFind}
          onClose={closeFind}
        />
      ) : null}
      <div className="relative flex min-h-0 flex-1">
        {outlineOpen ? (
          <aside
            className="absolute inset-y-0 left-0 z-10 flex max-w-[85%] flex-col overflow-hidden border-r bg-background md:relative md:z-auto md:max-w-none md:shrink-0"
            style={{ width: outlineWidth }}
          >
            <OutlinePanel
              items={outline}
              collapsed={collapsed}
              selectedId={selection?.id ?? null}
              onSelect={focusById}
              onToggle={(id) => setFolded(id, !collapsed.has(id))}
              onExpandAll={expandEverything}
              onCollapseAll={collapseEverything}
              onRename={renameTopic}
              onMove={moveTopic}
              onMoveAdjacent={moveAdjacent}
              canDrop={canDropOutline}
              onClose={() => setOutlineOpen(false)}
            />
            <OutlineResizeHandle width={outlineWidth} onChange={resizeOutline} />
          </aside>
        ) : null}
        <div
          className={cn(
            'relative min-h-0 flex-1 overflow-hidden mindmap-canvas',
            theme === 'dark' ? 'mindmap-theme-dark' : 'mindmap-theme-light',
          )}
          data-testid="mindmap-canvas"
          data-canvas-bg={visual.background}
          data-motion={visual.motion}
        >
          {load.phase === 'loading' ? (
            <p className="p-6 text-sm text-muted-foreground">{t('mindmap.loading')}</p>
          ) : null}
          <div ref={containerRef} className="mindmap-engine-host absolute inset-0" />
          <ZoomControls scale={scale} disabled={controlsDisabled} onAction={handleAction} />
          {load.phase === 'ready' ? <TourCard /> : null}
        </div>
        {relation || selection ? (
          <aside className="absolute inset-y-0 right-0 z-10 flex w-72 max-w-[85%] flex-col overflow-hidden border-l bg-background md:static md:z-auto md:max-w-none md:shrink-0">
            {/* The only scroll area in the panel, so the app shows one scrollbar here. */}
            <div className="mindmap-scroll min-h-0 flex-1 overflow-y-auto">
              {relation ? (
                <RelationPanel
                  key={relation.id}
                  relation={relation}
                  disabled={controlsDisabled}
                  onPatch={handleRelationPatch}
                  onDelete={() => setPendingDelete({ kind: 'relation' })}
                />
              ) : selection ? (
                <TopicPanel
                  key={selection.id}
                  topic={{ ...selection, imageUrl }}
                  disabled={controlsDisabled}
                  onPatch={handlePatch}
                  onImage={(file) => void handleImage(file)}
                  onClearImage={() => handlePatch({ meta: { image: undefined } })}
                />
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={
          pendingDelete?.kind === 'topic'
            ? t('mindmap.topic.deleteTitle', { count: pendingDelete.count })
            : t('mindmap.relation.deleteTitle')
        }
        description={
          pendingDelete?.kind === 'topic'
            ? t('mindmap.topic.deleteBody')
            : t('mindmap.relation.deleteBody')
        }
        confirmLabel={
          pendingDelete?.kind === 'topic'
            ? t('mindmap.topic.deleteConfirm')
            : t('mindmap.relation.deleteConfirm')
        }
        onConfirm={confirmDelete}
      />
      <StatusBar state={saveState} topicCount={topicCount} />
    </div>
  )
}
