import type { EditorAsset, EditorProject } from './editor/types'
import type { CaptionCue, RecordingFolder, RecordingMeta } from './types'

const DB_NAME = 'toolbox-recordings'
const DB_VERSION = 3
const META = 'meta'
const CHUNKS = 'chunks'
const FOLDERS = 'folders'
const PROJECTS = 'projects'
const EDITOR_ASSETS = 'editorAssets'

interface EditorProjectRow {
  recordingId: string
  project: EditorProject
  updatedAt: number
}

export interface EditorAssetRecord extends EditorAsset {
  recordingId: string
  blob: Blob
}

interface ChunkRow {
  recordingId: string
  seq: number
  blob: Blob
}

let dbPromise: Promise<IDBDatabase> | null = null

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: 'id' }).createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains(CHUNKS)) {
        db.createObjectStore(CHUNKS, { keyPath: ['recordingId', 'seq'] }).createIndex('recordingId', 'recordingId')
      }
      if (!db.objectStoreNames.contains(FOLDERS)) {
        db.createObjectStore(FOLDERS, { keyPath: 'id' }).createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains(PROJECTS)) {
        db.createObjectStore(PROJECTS, { keyPath: 'recordingId' })
      }
      if (!db.objectStoreNames.contains(EDITOR_ASSETS)) {
        db.createObjectStore(EDITOR_ASSETS, { keyPath: 'id' }).createIndex('recordingId', 'recordingId')
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function appendChunk(recordingId: string, seq: number, blob: Blob): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(CHUNKS, 'readwrite')
  tx.objectStore(CHUNKS).put({ recordingId, seq, blob } satisfies ChunkRow)
  await done(tx)
}

export async function saveMeta(meta: RecordingMeta): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(META, 'readwrite')
  tx.objectStore(META).put(meta)
  await done(tx)
}

export async function getMeta(id: string): Promise<RecordingMeta | undefined> {
  if (!hasIndexedDb()) return undefined
  const db = await openDb()
  return request(db.transaction(META).objectStore(META).get(id) as IDBRequest<RecordingMeta | undefined>)
}

export async function listRecordings(): Promise<RecordingMeta[]> {
  if (!hasIndexedDb()) return []
  try {
    const db = await openDb()
    const all = await request(db.transaction(META).objectStore(META).getAll() as IDBRequest<RecordingMeta[]>)
    return all.sort((a, b) => b.createdAt - a.createdAt)
  } catch {
    return []
  }
}

async function chunkRows(recordingId: string): Promise<ChunkRow[]> {
  const db = await openDb()
  const index = db.transaction(CHUNKS).objectStore(CHUNKS).index('recordingId')
  const rows = await request(index.getAll(IDBKeyRange.only(recordingId)) as IDBRequest<ChunkRow[]>)
  return rows.sort((a, b) => a.seq - b.seq)
}

export async function getRecordingBlob(id: string, mimeType: string): Promise<Blob> {
  const rows = await chunkRows(id)
  return new Blob(rows.map((r) => r.blob), { type: mimeType })
}

export async function renameRecording(id: string, name: string): Promise<void> {
  const meta = await getMeta(id)
  if (meta) await saveMeta({ ...meta, name })
}

export async function patchRecording(id: string, patch: Partial<RecordingMeta>): Promise<RecordingMeta | undefined> {
  const meta = await getMeta(id)
  if (!meta) return undefined
  const next = { ...meta, ...patch, id: meta.id }
  await saveMeta(next)
  return next
}

export async function dropChunks(recordingId: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(CHUNKS, 'readwrite')
  tx.objectStore(CHUNKS).delete(IDBKeyRange.bound([recordingId, 0], [recordingId, Number.MAX_SAFE_INTEGER]))
  await done(tx)
}

const MEDIA_CHUNK = 1024 * 1024

export async function writeRecordingBlob(id: string, blob: Blob): Promise<void> {
  await dropChunks(id)
  let seq = 0
  for (let offset = 0; offset < blob.size; offset += MEDIA_CHUNK) {
    await appendChunk(id, seq, blob.slice(offset, offset + MEDIA_CHUNK))
    seq += 1
  }
}

export async function replaceRecordingMedia(
  id: string,
  blob: Blob,
  patch: Partial<RecordingMeta>,
): Promise<RecordingMeta | undefined> {
  const meta = await getMeta(id)
  if (!meta) return undefined
  await writeRecordingBlob(id, blob)
  const next: RecordingMeta = {
    ...meta,
    ...patch,
    id,
    size: blob.size,
    mimeType: patch.mimeType ?? blob.type ?? meta.mimeType,
  }
  await saveMeta(next)
  notifyRecordingsChanged()
  return next
}

export async function duplicateRecording(id: string): Promise<RecordingMeta | undefined> {
  const meta = await getMeta(id)
  if (!meta) return undefined
  const newId = crypto.randomUUID()
  const rows = await chunkRows(id)
  const db = await openDb()
  const tx = db.transaction([META, CHUNKS], 'readwrite')
  for (const row of rows) {
    tx.objectStore(CHUNKS).put({ recordingId: newId, seq: row.seq, blob: row.blob } satisfies ChunkRow)
  }
  const copy: RecordingMeta = {
    ...meta,
    id: newId,
    name: `${meta.name} copy`,
    createdAt: Date.now(),
  }
  tx.objectStore(META).put(copy)
  await done(tx)
  notifyRecordingsChanged()
  return copy
}

export async function deleteRecording(id: string): Promise<void> {
  await deleteEditorData(id)
  const db = await openDb()
  const tx = db.transaction([META, CHUNKS], 'readwrite')
  tx.objectStore(META).delete(id)
  tx.objectStore(CHUNKS).delete(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]))
  await done(tx)
}

export async function deleteRecordings(ids: readonly string[]): Promise<void> {
  if (!ids.length) return
  for (const id of ids) await deleteRecording(id)
}

export async function listFolders(): Promise<RecordingFolder[]> {
  if (!hasIndexedDb()) return []
  try {
    const db = await openDb()
    const all = await request(db.transaction(FOLDERS).objectStore(FOLDERS).getAll() as IDBRequest<RecordingFolder[]>)
    return all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  } catch {
    return []
  }
}

export async function saveFolder(folder: RecordingFolder): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(FOLDERS, 'readwrite')
  tx.objectStore(FOLDERS).put(folder)
  await done(tx)
}

export async function createFolder(name: string): Promise<RecordingFolder> {
  const folder: RecordingFolder = {
    id: crypto.randomUUID(),
    name: name.trim() || 'Untitled folder',
    createdAt: Date.now(),
  }
  await saveFolder(folder)
  notifyRecordingsChanged()
  return folder
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const folders = await listFolders()
  const folder = folders.find((item) => item.id === id)
  if (!folder) return
  await saveFolder({ ...folder, name: name.trim() || folder.name })
  notifyRecordingsChanged()
}

export async function deleteFolder(id: string, moveTo: string | null = null): Promise<void> {
  const recordings = await listRecordings()
  const db = await openDb()
  const tx = db.transaction([META, FOLDERS], 'readwrite')
  tx.objectStore(FOLDERS).delete(id)
  for (const item of recordings) {
    if (item.folderId !== id) continue
    tx.objectStore(META).put({ ...item, folderId: moveTo })
  }
  await done(tx)
  notifyRecordingsChanged()
}

export async function moveRecording(id: string, folderId: string | null): Promise<void> {
  await patchRecording(id, { folderId })
  notifyRecordingsChanged()
}

export async function moveRecordings(ids: readonly string[], folderId: string | null): Promise<void> {
  for (const id of ids) await patchRecording(id, { folderId })
  notifyRecordingsChanged()
}

export async function saveCaptions(id: string, captions: CaptionCue[]): Promise<void> {
  await patchRecording(id, { captions })
  notifyRecordingsChanged()
}

export async function estimateRecordingUsage(): Promise<{ used: number; quota: number }> {
  const recordings = await listRecordings()
  const used = recordings.reduce((sum, item) => sum + (item.size || 0), 0)
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    const estimate = await navigator.storage.estimate()
    return { used: estimate.usage ?? used, quota: estimate.quota ?? 0 }
  }
  return { used, quota: 0 }
}

export function subscribeRecordings(onChange: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined
  const channel = new BroadcastChannel(DB_NAME)
  channel.onmessage = () => onChange()
  return () => channel.close()
}

export function notifyRecordingsChanged(): void {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(DB_NAME)
  channel.postMessage('changed')
  channel.close()
}

export async function saveEditorProject(project: EditorProject): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(PROJECTS, 'readwrite')
  tx.objectStore(PROJECTS).put({
    recordingId: project.recordingId,
    project,
    updatedAt: Date.now(),
  } satisfies EditorProjectRow)
  await done(tx)
}

export async function getEditorProject(recordingId: string): Promise<EditorProject | undefined> {
  if (!hasIndexedDb()) return undefined
  const db = await openDb()
  if (!db.objectStoreNames.contains(PROJECTS)) return undefined
  const row = await request(
    db.transaction(PROJECTS).objectStore(PROJECTS).get(recordingId) as IDBRequest<EditorProjectRow | undefined>,
  )
  return row?.project
}

export async function saveEditorAsset(recordingId: string, asset: EditorAsset, blob: Blob): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(EDITOR_ASSETS, 'readwrite')
  tx.objectStore(EDITOR_ASSETS).put({
    ...asset,
    recordingId,
    blob,
  } satisfies EditorAssetRecord)
  await done(tx)
}

export async function listEditorAssets(recordingId: string): Promise<EditorAssetRecord[]> {
  if (!hasIndexedDb()) return []
  const db = await openDb()
  if (!db.objectStoreNames.contains(EDITOR_ASSETS)) return []
  const index = db.transaction(EDITOR_ASSETS).objectStore(EDITOR_ASSETS).index('recordingId')
  return request(index.getAll(IDBKeyRange.only(recordingId)) as IDBRequest<EditorAssetRecord[]>)
}

export async function getEditorAsset(id: string): Promise<EditorAssetRecord | undefined> {
  if (!hasIndexedDb()) return undefined
  const db = await openDb()
  if (!db.objectStoreNames.contains(EDITOR_ASSETS)) return undefined
  return request(db.transaction(EDITOR_ASSETS).objectStore(EDITOR_ASSETS).get(id) as IDBRequest<EditorAssetRecord | undefined>)
}

export async function deleteEditorAsset(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(EDITOR_ASSETS, 'readwrite')
  tx.objectStore(EDITOR_ASSETS).delete(id)
  await done(tx)
}

export async function deleteEditorData(recordingId: string): Promise<void> {
  if (!hasIndexedDb()) return
  const db = await openDb()
  const names = [PROJECTS, EDITOR_ASSETS].filter((name) => db.objectStoreNames.contains(name))
  if (!names.length) return
  const assets = names.includes(EDITOR_ASSETS) ? await listEditorAssets(recordingId) : []
  const tx = db.transaction(names, 'readwrite')
  if (names.includes(PROJECTS)) tx.objectStore(PROJECTS).delete(recordingId)
  if (names.includes(EDITOR_ASSETS)) {
    const store = tx.objectStore(EDITOR_ASSETS)
    for (const asset of assets) store.delete(asset.id)
  }
  await done(tx)
}
