import { loadFromBlob } from '@excalidraw/excalidraw'

import { parseSceneJson, prepareScene, type SceneContent } from './logic'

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

export async function prepareImportedFile(file: File) {
  return prepareScene(await sceneFromFile(file))
}
