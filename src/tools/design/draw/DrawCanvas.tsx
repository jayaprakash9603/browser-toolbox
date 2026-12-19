import { Excalidraw, loadFromBlob, MainMenu, MIME_TYPES, serializeAsJSON } from '@excalidraw/excalidraw'
import { FooterRightPortal } from '@excaliself/components/excalidraw-portal'
import type { OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  LibraryItems,
} from '@excalidraw/excalidraw/types'
import {
  CheckIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  GripIcon,
  MousePointerClickIcon,
  PanelLeftIcon,
  XIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import {
  dottedInkForPaper,
  dottedPaperFill,
  drawPageUrl,
  getDrawing,
  getDrawingFiles,
  getLibraryItems,
  pageDrawCanvasBackground,
  pageDrawGridModeEnabled,
  pageDrawShowsDottedCanvas,
  saveLibraryItems,
  saveScene,
  subscribeLibraryChanges,
  type InstalledDrawLibrary,
} from '@/core/draw'
import { fileOpen, fileSave } from '@/shims/browser-fs-access'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import { inspectDrawFile } from './importFile'
import { sanitizeFileName } from './logic'
import { OverlayToolbar, type OverlayCanvasMenu, type RecordingPageTool } from './OverlayToolbar'
import { shouldPinDrawingsToPage } from './pageScrollCamera'
import { useDrawDottedCanvas } from './usePageDrawSeeThrough'
import { useRecordingPageScroll } from './useRecordingPageScroll'

import './draw.css'
import '@excalidraw/excalidraw/index.css'

import { buildInitialSceneData, buildScenePayload, payloadSignature, type FitTo, type SceneData } from './scene'
import { useAutoSave } from './useAutoSave'

const FIT_OFFSETS = { top: 80, right: 16, bottom: 16, left: 16 }

function useHtmlTheme(): 'light' | 'dark' {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains('dark'))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark ? 'dark' : 'light'
}

export function DrawCanvas({
  drawingId,
  readOnly = false,
  overlay = false,
  seeThrough = false,
  recording = false,
  openLibrary = false,
  libraryNotice = null,
  onOpenDrawings,
  onOpenTab,
  onClickPage,
  onCloseOverlay,
  onToggleSeeThrough,
}: {
  drawingId: string
  readOnly?: boolean
  overlay?: boolean
  seeThrough?: boolean
  recording?: boolean
  openLibrary?: boolean
  libraryNotice?: InstalledDrawLibrary | null
  onOpenDrawings?: () => void
  onOpenTab?: () => void
  onClickPage?: () => void
  onCloseOverlay?: () => void
  onToggleSeeThrough?: () => void
}) {
  const { t } = useTranslation()
  const theme = useHtmlTheme()
  const [fitTo, setFitTo] = useState<FitTo>()
  const [initialData, setInitialData] = useState<ExcalidrawInitialDataState | null>(null)
  const [isDataCorrupt, setIsDataCorrupt] = useState(false)
  const [corruptAcknowledged, setCorruptAcknowledged] = useState(false)
  const [storedFileIds, setStoredFileIds] = useState<Set<string>>(new Set())
  const [saveError, setSaveError] = useState(false)
  const [imageWarning, setImageWarning] = useState(false)
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const [apiReady, setApiReady] = useState(false)
  const opaqueColorRef = useRef('#ffffff')
  const [paperColor, setPaperColor] = useState('#ffffff')
  const lockingZoomRef = useRef(false)
  const lockingFillRef = useRef(false)
  const lockingGridRef = useRef(false)
  const pinToPage = shouldPinDrawingsToPage(recording, overlay && seeThrough)
  const { snapCamera } = useRecordingPageScroll({
    enabled: pinToPage,
    lockWheelZoom: pinToPage,
    api: apiReady ? apiRef.current : null,
  })
  const [pageTool, setPageTool] = useState<RecordingPageTool>('pointer')
  const [canvasToolType, setCanvasToolType] = useState<string>('selection')
  const pageToolRef = useRef<RecordingPageTool>('pointer')
  pageToolRef.current = pageTool
  const [dottedCanvas, setDottedCanvas] = useDrawDottedCanvas()
  const [gridModeEnabled, setGridModeEnabled] = useState(false)
  const gridModeRef = useRef(false)
  const showDotted = pageDrawShowsDottedCanvas(dottedCanvas, {
    seeThroughOverlay: overlay && seeThrough,
    gridModeEnabled,
  })
  const showDottedRef = useRef(showDotted)
  showDottedRef.current = showDotted
  const dottedPaper = dottedPaperFill(paperColor, theme === 'dark')
  const dottedInk = dottedInkForPaper(dottedPaper)
  const libraryReturnUrl = useMemo(() => drawPageUrl(drawingId), [drawingId])

  const measureCanvas = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    setFitTo({
      width: node.clientWidth,
      height: node.clientHeight,
      offsets: FIT_OFFSETS,
    })
  }, [])

  useEffect(() => {
    if (!fitTo) return
    let cancelled = false
    void (async () => {
      const [drawing, files, libraryItems] = await Promise.all([
        getDrawing(drawingId),
        getDrawingFiles(drawingId),
        getLibraryItems(),
      ])
      if (cancelled || !drawing) return
      const scene = buildInitialSceneData({ data: drawing.data, files }, recording ? undefined : fitTo, {
        lockZoom: recording,
      })
      if (cancelled) return
      setStoredFileIds(new Set(files.map((file) => file.fileId)))
      setIsDataCorrupt(scene.isDataCorrupt)
      const initial = scene.initialData
      const storedColor =
        typeof initial.appState?.viewBackgroundColor === 'string'
          ? initial.appState.viewBackgroundColor
          : null
      opaqueColorRef.current = pageDrawCanvasBackground(false, storedColor, theme === 'dark')
      setPaperColor(opaqueColorRef.current)
      const gridOn = Boolean(initial.appState?.gridModeEnabled)
      gridModeRef.current = gridOn
      setGridModeEnabled(gridOn)
      setInitialData({
        ...initial,
        appState: {
          ...initial.appState,
          viewBackgroundColor: pageDrawCanvasBackground(
            overlay && seeThrough,
            storedColor,
            theme === 'dark',
            pageDrawShowsDottedCanvas(dottedCanvas, {
              seeThroughOverlay: overlay && seeThrough,
              gridModeEnabled: gridOn,
            }),
          ),
          gridModeEnabled: pageDrawGridModeEnabled(gridOn, overlay && seeThrough),
        },
        libraryItems: libraryItems as LibraryItems,
      })
    })()
    return () => {
      cancelled = true
    }
  }, [drawingId, fitTo, overlay, theme])

  const autoSavePaused = readOnly || (isDataCorrupt && !corruptAcknowledged)

  const saveScenePayload = useCallback(
    async (payload: ReturnType<typeof buildScenePayload>) => {
      if (payload.oversizedFileIds.length > 0) setImageWarning(true)
      await saveScene(drawingId, {
        data: payload.data,
        searchText: payload.searchText,
        files: payload.files.map((file) => ({ ...file, drawingId })),
      })
      setStoredFileIds(new Set(payload.files.map((file) => file.fileId)))
      setSaveError(false)
      return 'saved' as const
    },
    [drawingId],
  )

  const { saving, saved, handleChange, flush } = useAutoSave({
    toPayload: (scene: SceneData) => buildScenePayload(scene, storedFileIds),
    getSignature: payloadSignature,
    onSave: saveScenePayload,
    skipInitialChange: true,
    paused: autoSavePaused,
    onError: () => setSaveError(true),
  })

  useEffect(() => () => {
    void flush()
  }, [flush, drawingId])

  const handleSceneChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
      const color = appState.viewBackgroundColor
      const gridOn = Boolean(appState.gridModeEnabled)
      if (seeThrough && gridOn && !lockingGridRef.current) {
        lockingGridRef.current = true
        gridModeRef.current = false
        setGridModeEnabled(false)
        apiRef.current?.updateScene({
          appState: { gridModeEnabled: false },
        })
        queueMicrotask(() => {
          lockingGridRef.current = false
        })
      } else if (gridModeRef.current !== gridOn) {
        gridModeRef.current = gridOn
        setGridModeEnabled(gridOn)
      }
      if (color && color !== 'transparent') {
        if (opaqueColorRef.current !== color) {
          opaqueColorRef.current = color
          setPaperColor(color)
        }
        if (showDottedRef.current && !lockingFillRef.current) {
          lockingFillRef.current = true
          apiRef.current?.updateScene({
            appState: { viewBackgroundColor: 'transparent' },
          })
          queueMicrotask(() => {
            lockingFillRef.current = false
          })
        }
      }
      if (recording) {
        if (pinToPage) {
          const zoom = appState.zoom?.value
          if (typeof zoom === 'number' && zoom !== 1 && !lockingZoomRef.current) {
            lockingZoomRef.current = true
            apiRef.current?.updateScene({
              appState: { zoom: { value: 1 as AppState['zoom']['value'] } },
            })
            queueMicrotask(() => {
              lockingZoomRef.current = false
            })
          }
          snapCamera(appState)
        }
        const toolType = appState.activeTool?.type
        setCanvasToolType(toolType ?? 'selection')
        if (
          pageToolRef.current !== 'pointer' &&
          toolType &&
          toolType !== 'selection' &&
          toolType !== 'hand'
        ) {
          setPageTool('pointer')
        }
      }
      const persistApp =
        seeThrough || showDotted || (overlay && (!color || color === 'transparent'))
          ? { ...appState, viewBackgroundColor: opaqueColorRef.current }
          : appState
      handleChange({
        elements,
        appState: seeThrough ? { ...persistApp, gridModeEnabled: false } : persistApp,
        files,
      })
    },
    [handleChange, overlay, seeThrough, showDotted, recording, pinToPage, snapCamera],
  )

  useEffect(() => {
    if (!initialData || !apiReady) return
    const api = apiRef.current
    if (!api) return
    api.updateScene({
      appState: {
        viewBackgroundColor: pageDrawCanvasBackground(
          seeThrough,
          opaqueColorRef.current,
          theme === 'dark',
          showDotted,
        ),
        gridModeEnabled: pageDrawGridModeEnabled(gridModeRef.current, seeThrough),
      },
    })
    if (seeThrough) {
      gridModeRef.current = false
      setGridModeEnabled(false)
    }
    if (pinToPage) {
      api.updateScene({
        appState: { zoom: { value: 1 as AppState['zoom']['value'] } },
      })
    }
  }, [overlay, seeThrough, showDotted, paperColor, initialData, theme, recording, apiReady, pinToPage])

  useEffect(() => {
    if (recording) return
    setPageTool('pointer')
  }, [recording])

  const handleLibraryChange = useCallback((items: LibraryItems) => {
    void saveLibraryItems(items, { notify: false })
  }, [])

  useEffect(() => {
    if (readOnly) return
    return subscribeLibraryChanges(() => {
      const api = apiRef.current
      if (!api) return
      void getLibraryItems().then((items) => {
        void api.updateLibrary({
          libraryItems: items as LibraryItems,
          merge: false,
          openLibraryMenu: true,
        })
      })
    })
  }, [readOnly])

  useEffect(() => {
    if (!openLibrary || !initialData || readOnly) return
    let cancelled = false
    const tryOpen = () => {
      const api = apiRef.current
      if (!api) return false
      void getLibraryItems().then((items) => {
        if (cancelled) return
        void api.updateLibrary({
          libraryItems: items as LibraryItems,
          merge: false,
          openLibraryMenu: true,
        })
      })
      return true
    }
    if (tryOpen()) return () => {
      cancelled = true
    }
    const timer = window.setInterval(() => {
      if (tryOpen()) window.clearInterval(timer)
    }, 50)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [openLibrary, initialData, drawingId, readOnly])

  useEffect(() => {
    if (!libraryNotice || !initialData) return
    let cancelled = false
    const tryToast = () => {
      const api = apiRef.current
      if (!api) return false
      const count = libraryNotice.added > 0 ? libraryNotice.added : libraryNotice.incoming
      api.setToast({
        message:
          libraryNotice.added === 0
            ? t('draw.libraryAlready')
            : t('draw.importedLibrary', { count }),
      })
      return true
    }
    if (tryToast()) return
    const timer = window.setInterval(() => {
      if (cancelled || tryToast()) window.clearInterval(timer)
    }, 50)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [libraryNotice, initialData, t])

  const handleLoadFromFile = useCallback(async () => {
    const api = apiRef.current
    if (!api || readOnly) return
    try {
      const picked = await fileOpen({
        description: 'Excalidraw files',
        extensions: ['.excalidraw', '.excalidrawlib', '.json', '.png', '.svg'],
      })
      const file = Array.isArray(picked) ? picked[0] : picked
      if (!file) return
      const imported = await inspectDrawFile(file)
      if (imported.kind === 'library') {
        await api.updateLibrary({
          libraryItems: imported.items as LibraryItems,
          merge: true,
          defaultStatus: 'published',
          openLibraryMenu: true,
        })
        api.setToast({ message: t('draw.importedLibrary', { count: imported.items.length }) })
        return
      }
      if (api.getSceneElements().length > 0 && !window.confirm(t('draw.replaceScene'))) return
      const restored = await loadFromBlob(file, api.getAppState(), api.getSceneElements())
      api.updateScene({
        elements: restored.elements,
        appState: restored.appState,
      })
      const files = Object.values(restored.files ?? {})
      if (files.length > 0) api.addFiles(files)
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return
      api.setToast({ message: t('draw.invalidFile') })
    }
  }, [readOnly, t])

  const handleSaveToFile = useCallback(async () => {
    const api = apiRef.current
    if (!api) return
    try {
      const json = serializeAsJSON(api.getSceneElements(), api.getAppState(), api.getFiles(), 'local')
      const name = sanitizeFileName(api.getName() || t('draw.untitled'))
      await fileSave(new Blob([json], { type: MIME_TYPES.excalidraw }), { fileName: `${name}.excalidraw` })
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return
      api.setToast({ message: t('draw.saveError') })
    }
  }, [t])

  const handleExportImage = useCallback(() => {
    apiRef.current?.updateScene({ appState: { openDialog: { name: 'imageExport' } } })
  }, [])

  const handleFindOnCanvas = useCallback(() => {
    apiRef.current?.toggleSidebar({ name: 'default', tab: 'search' })
  }, [])

  const handleHelp = useCallback(() => {
    apiRef.current?.updateScene({ appState: { openDialog: { name: 'help' } } })
  }, [])

  const handleResetCanvas = useCallback(() => {
    const api = apiRef.current
    if (!api || readOnly) return
    if (!window.confirm(t('draw.resetCanvasConfirm'))) return
    api.resetScene()
    api.history.clear()
    if (overlay && seeThrough) {
      api.updateScene({ appState: { viewBackgroundColor: 'transparent' } })
    }
  }, [overlay, readOnly, seeThrough, t])

  const overlayCanvasMenu = useMemo<OverlayCanvasMenu | undefined>(() => {
    if (!(overlay && seeThrough)) return undefined
    return {
      onLoadFromFile: readOnly ? undefined : () => void handleLoadFromFile(),
      onSaveTo: () => void handleSaveToFile(),
      onExportImage: handleExportImage,
      onFindOnCanvas: handleFindOnCanvas,
      onHelp: handleHelp,
      onResetCanvas: readOnly ? undefined : handleResetCanvas,
      onToggleDottedCanvas:
        gridModeEnabled ? undefined : () => void setDottedCanvas(!dottedCanvas),
      dottedCanvas,
      dottedCanvasDisabled: gridModeEnabled,
    }
  }, [
    handleExportImage,
    handleFindOnCanvas,
    handleHelp,
    dottedCanvas,
    gridModeEnabled,
    handleLoadFromFile,
    handleResetCanvas,
    handleSaveToFile,
    overlay,
    readOnly,
    seeThrough,
    setDottedCanvas,
  ])

  const status = useMemo(() => {
    if (saveError) return t('draw.saveError')
    if (saving) return t('draw.saving')
    if (saved) return t('draw.saved')
    return null
  }, [saveError, saving, saved, t])

  return (
    <div
      ref={measureCanvas}
      className={cn(
        'one-panel-draw-canvas',
        overlay && 'one-panel-draw-canvas--overlay',
        overlay && seeThrough && 'one-panel-draw-canvas--see-through',
        overlay && recording && 'one-panel-draw-canvas--recording',
        pinToPage && 'one-panel-draw-canvas--page-pinned',
        showDotted && 'one-panel-draw-canvas--dotted',
      )}
      style={
        showDotted
          ? ({
              '--one-panel-dot-paper': dottedPaper,
              '--one-panel-dot-ink': dottedInk,
            } as CSSProperties)
          : undefined
      }
    >
      {!fitTo || !initialData ? (
        <div className="grid h-full place-items-center text-xs text-muted-foreground">{t('nav.loading')}</div>
      ) : (
      <Excalidraw
        key={drawingId}
        initialData={initialData}
        theme={overlay && seeThrough ? 'light' : theme}
        name={drawingId}
        viewModeEnabled={readOnly}
        aiEnabled={false}
        isCollaborating={false}
        libraryReturnUrl={libraryReturnUrl}
        excalidrawAPI={(api) => {
          apiRef.current = api
          setApiReady(true)
        }}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            saveToActiveFile: true,
            toggleTheme: false,
          },
        }}
        onChange={readOnly ? undefined : handleSceneChange}
        onLibraryChange={readOnly ? undefined : handleLibraryChange}
      >
        {overlay && seeThrough ? (
          <MainMenu />
        ) : (
          <MainMenu>
            {onOpenDrawings ? (
              <MainMenu.Item icon={<PanelLeftIcon />} onSelect={onOpenDrawings}>
                {t('draw.drawings')}
              </MainMenu.Item>
            ) : null}
            {onOpenTab ? (
              <MainMenu.Item icon={<ExternalLinkIcon />} onSelect={onOpenTab}>
                {t('draw.openTab')}
              </MainMenu.Item>
            ) : null}
            {overlay && recording ? null : onClickPage ? (
              <MainMenu.Item icon={<MousePointerClickIcon />} onSelect={onClickPage}>
                {t('draw.clickPage')}
              </MainMenu.Item>
            ) : null}
            {onCloseOverlay ? (
              <MainMenu.Item icon={<XIcon />} onSelect={onCloseOverlay}>
                {t('draw.closeOverlay')}
              </MainMenu.Item>
            ) : null}
            {onOpenDrawings || onOpenTab || onClickPage || onCloseOverlay ? <MainMenu.Separator /> : null}
            {readOnly ? null : (
              <MainMenu.Item icon={<FolderOpenIcon />} onSelect={() => void handleLoadFromFile()}>
                {t('draw.loadFromFile')}
              </MainMenu.Item>
            )}
            <MainMenu.DefaultItems.SaveToActiveFile />
            <MainMenu.DefaultItems.Export />
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
            <>
              <MainMenu.Separator />
              <MainMenu.Item
                disabled={gridModeEnabled}
                selected={dottedCanvas}
                icon={dottedCanvas ? <CheckIcon /> : <GripIcon />}
                onSelect={() => {
                  if (gridModeEnabled) return
                  void setDottedCanvas(!dottedCanvas)
                }}
              >
                {t('draw.dottedCanvas')}
              </MainMenu.Item>
              <MainMenu.DefaultItems.ChangeCanvasBackground />
            </>
          </MainMenu>
        )}
      </Excalidraw>
      )}
      {overlay ? (
        <OverlayToolbar
          onClickPage={onClickPage}
          onOpenTab={onOpenTab}
          onCloseOverlay={onCloseOverlay}
          canvasMenu={overlayCanvasMenu}
          pagePassThrough={recording && seeThrough && canvasToolType === 'selection'}
          onOpenLibrary={
            readOnly
              ? undefined
              : () => {
                  const api = apiRef.current
                  if (!api) return
                  void getLibraryItems().then((items) => {
                    void api.updateLibrary({
                      libraryItems: items as LibraryItems,
                      merge: false,
                      openLibraryMenu: true,
                    })
                  })
                }
          }
          seeThrough={seeThrough}
          onToggleSeeThrough={onToggleSeeThrough}
          recording={recording}
          pageTool={pageTool}
          onPageTool={(tool) => {
            setPageTool(tool)
            if (tool !== 'pointer') apiRef.current?.setActiveTool({ type: 'selection' })
          }}
        />
      ) : null}
      {!readOnly ? (
        <FooterRightPortal>
          <span className={cn('one-panel-draw-save', saveError && 'text-destructive')}>{status}</span>
        </FooterRightPortal>
      ) : null}
      {isDataCorrupt && !corruptAcknowledged && !readOnly ? (
        <div className="absolute inset-x-3 top-3 z-20 rounded-lg border bg-background/95 p-3 text-xs shadow-sm">
          <p>{t('draw.corrupt')}</p>
          <Button type="button" size="xs" className="mt-2" onClick={() => setCorruptAcknowledged(true)}>
            {t('draw.editAnyway')}
          </Button>
        </div>
      ) : null}
      {imageWarning ? (
        <p className="absolute bottom-10 left-3 z-20 max-w-xs rounded-md border bg-background/95 px-2 py-1 text-[11px] text-muted-foreground">
          {t('draw.imageTooLarge')}
        </p>
      ) : null}
    </div>
  )
}
