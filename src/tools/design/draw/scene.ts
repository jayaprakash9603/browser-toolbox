import {
  getCommonBounds,
  getNonDeletedElements,
  restore,
  serializeAsJSON,
  zoomToFitBounds,
} from '@excalidraw/excalidraw'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  ExcalidrawInitialDataState,
} from '@excalidraw/excalidraw/types'

import type { DrawFile } from '@/core/draw'

import {
  scenePayloadSignature,
  searchTextFromScene,
  selectOversizedImages,
  toPersistedFiles,
  type BinaryFileLike,
} from './logic'

export type SceneData = {
  elements: readonly ExcalidrawElement[]
  appState: AppState
  files: BinaryFiles
}

export type FitTo = {
  width: number
  height: number
  offsets?: { top: number; right: number; bottom: number; left: number }
}

export type ScenePersistPayload = {
  data: string
  searchText: string
  files: Omit<DrawFile, 'drawingId'>[]
  oversizedFileIds: string[]
}

export function toBinaryFiles(files: DrawFile[] | Omit<DrawFile, 'drawingId'>[]): BinaryFiles {
  const result: Record<string, BinaryFileData> = {}
  for (const file of files) {
    result[file.fileId] = {
      id: file.fileId,
      mimeType: file.mimeType,
      dataURL: file.dataUrl,
      created: file.createdAt || 0,
    } as BinaryFileData
  }
  return result as BinaryFiles
}

function parseSceneData(raw: string | undefined | null): {
  parsed: ExcalidrawInitialDataState | null
  isCorrupt: boolean
} {
  if (!raw) return { parsed: null, isCorrupt: false }
  try {
    return { parsed: JSON.parse(raw) as ExcalidrawInitialDataState, isCorrupt: false }
  } catch {
    return { parsed: null, isCorrupt: true }
  }
}

export function buildInitialSceneData(
  drawing: { data: string; files?: DrawFile[] | null } | null | undefined,
  fitTo?: FitTo,
  options?: { lockZoom?: boolean },
): { initialData: ExcalidrawInitialDataState; isDataCorrupt: boolean } {
  const files = toBinaryFiles(drawing?.files ?? [])
  const { parsed, isCorrupt } = parseSceneData(drawing?.data)
  const restored = restore(
    parsed ? { elements: parsed.elements, appState: parsed.appState, files } : null,
    null,
    null,
  )
  restored.appState.collaborators = new Map()
  if (options?.lockZoom) {
    restored.appState = {
      ...restored.appState,
      zoom: { value: 1 as AppState['zoom']['value'] },
      scrollX: 0,
      scrollY: 0,
    }
    return { initialData: { ...restored, files }, isDataCorrupt: isCorrupt }
  }
  const elements = fitTo ? getNonDeletedElements(restored.elements) : []
  if (fitTo && elements.length > 0) {
    const { width, height, offsets } = fitTo
    const fitted = zoomToFitBounds({
      appState: {
        ...restored.appState,
        width,
        height,
        offsetTop: 0,
        offsetLeft: 0,
      },
      bounds: getCommonBounds(elements),
      canvasOffsets: offsets,
      fitToViewport: false,
      viewportZoomFactor: 0.9,
    }).appState
    const snap = (scroll: number) => Math.round(scroll * fitted.zoom.value) / fitted.zoom.value
    restored.appState = {
      ...restored.appState,
      scrollX: snap(fitted.scrollX),
      scrollY: snap(fitted.scrollY),
      zoom: fitted.zoom,
    }
  }
  return { initialData: { ...restored, files }, isDataCorrupt: isCorrupt }
}

export function buildScenePayload(
  scene: SceneData,
  storedFileIds: ReadonlySet<string>,
): ScenePersistPayload {
  const elements = scene.elements as unknown as Record<string, unknown>[]
  const files = (scene.files ?? {}) as Record<string, BinaryFileLike | undefined>
  const oversizedFileIds = selectOversizedImages(elements, files, storedFileIds)
  const oversized = new Set(oversizedFileIds)
  const persisted = toPersistedFiles(elements, files).filter((file) => !oversized.has(file.fileId))
  const data = serializeAsJSON(scene.elements, scene.appState, scene.files ?? {}, 'database')
  return {
    data,
    searchText: searchTextFromScene(data),
    files: persisted,
    oversizedFileIds,
  }
}

export function payloadSignature(payload: ScenePersistPayload): string {
  return scenePayloadSignature(payload.data, payload.files)
}
