import { loadFromBlob } from '@excalidraw/excalidraw'

import {
  isJsonLikeDrawFile,
  isLibraryDocument,
  parseLibraryDocument,
  type DrawLibraryItem,
} from '@/core/draw'

import { parseSceneJson, prepareScene, type PreparedScene, type SceneContent } from './logic'

export type ImportedDrawFile =
  | { kind: 'scene'; scene: PreparedScene }
  | { kind: 'library'; items: DrawLibraryItem[] }

export async function sceneFromFile(file: File): Promise<SceneContent> {
  try {
    const restored = await loadFromBlob(file, null, null)
    const files: NonNullable<SceneContent['files']> = {}
    for (const [fileId, entry] of Object.entries(restored.files ?? {})) {
      files[fileId] = { mimeType: entry.mimeType, dataURL: entry.dataURL }
    }
    return {
      type: 'excalidraw',
      version: 2,
      source: 'https://excalidraw.com',
      elements: restored.elements as unknown as Record<string, unknown>[],
      appState: restored.appState as unknown as Record<string, unknown>,
      files,
    }
  } catch {
    return parseSceneJson(await file.text())
  }
}

export async function inspectDrawFile(file: File): Promise<ImportedDrawFile> {
  if (isJsonLikeDrawFile(file)) {
    const text = await file.text()
    try {
      const parsed = JSON.parse(text) as unknown
      if (isLibraryDocument(parsed)) {
        return { kind: 'library', items: parseLibraryDocument(parsed) }
      }
    } catch {
      // PNG/SVG with a .json-like name still go through loadFromBlob below.
    }
  }
  return { kind: 'scene', scene: prepareScene(await sceneFromFile(file)) }
}

export async function prepareImportedFile(file: File) {
  const imported = await inspectDrawFile(file)
  if (imported.kind !== 'scene') throw new Error('Not an Excalidraw scene')
  return imported.scene
}
