import { MIME_TYPES, serializeAsJSON } from '@excalidraw/excalidraw'
import { zipSync } from 'fflate'

import type { DrawDrawing, DrawFile } from '@/core/draw'

import { distinctFileNames, sanitizeFileName } from './logic'
import { buildInitialSceneData } from './scene'

export function toExcalidrawFile(drawing: {
  name: string
  data: string
  files: DrawFile[]
}): File {
  const { initialData, isDataCorrupt } = buildInitialSceneData(drawing)
  if (isDataCorrupt) throw new Error('The drawing scene is corrupt')
  const json = serializeAsJSON(
    initialData.elements ?? [],
    initialData.appState ?? {},
    initialData.files ?? {},
    'local',
  )
  return new File([json], `${sanitizeFileName(drawing.name)}.excalidraw`, {
    type: MIME_TYPES.excalidraw,
  })
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportDrawings(
  drawings: Array<DrawDrawing & { files: DrawFile[] }>,
): Promise<void> {
  const files = drawings.map((drawing) => toExcalidrawFile(drawing))
  if (files.length === 1) {
    downloadFile(files[0]!)
    return
  }
  const contents = await Promise.all(files.map(async (file) => new Uint8Array(await file.arrayBuffer())))
  const names = distinctFileNames(files.map((file) => file.name))
  const zip = zipSync(Object.fromEntries(names.map((name, i) => [name, contents[i]!])))
  const date = new Date().toISOString().slice(0, 10)
  downloadFile(new File([zip], `drawings-${date}.zip`, { type: 'application/zip' }))
}
