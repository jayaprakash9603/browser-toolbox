import { mergeDrawLibraryItems, notifyLibraryChanged, parseLibraryJson } from './library'
import { clearPendingLibrary, readPendingLibrary } from './pendingLibrary'
import type { DrawDrawing, DrawFile, DrawFolder, DrawLibraryRow, DrawMetaRow, DrawScenePayload } from './types'

const DB_NAME = 'one-panel-draw'
const DB_VERSION = 1
const DRAWINGS = 'drawings'
const FILES = 'files'
const FOLDERS = 'folders'
const LIBRARY = 'library'
const META = 'meta'

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
export const EMPTY_SCENE = JSON.stringify({
  type: 'excalidraw',
  version: 2,
  source: 'https://excalidraw.com',
  elements: [],
  appState: { viewBackgroundColor: '#ffffff' },
})

export const EMPTY_PAGE_SCENE = JSON.stringify({
  type: 'excalidraw',
  version: 2,
  source: 'https://excalidraw.com',
  elements: [],
  appState: { viewBackgroundColor: 'transparent' },
})

let dbPromise: Promise<IDBDatabase> | null = null

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(DRAWINGS)) {
        db.createObjectStore(DRAWINGS, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
      }
      if (!db.objectStoreNames.contains(FILES)) {
        const files = db.createObjectStore(FILES, { keyPath: ['drawingId', 'fileId'] })
        files.createIndex('drawingId', 'drawingId')
      }
      if (!db.objectStoreNames.contains(FOLDERS)) {
        db.createObjectStore(FOLDERS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(LIBRARY)) {
        db.createObjectStore(LIBRARY, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: 'id' })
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

export function createDrawingRecord(partial: Partial<DrawDrawing> = {}): DrawDrawing {
  const now = Date.now()
  return {
    id: typeof partial.id === 'string' && partial.id ? partial.id : crypto.randomUUID(),
    name: typeof partial.name === 'string' && partial.name.trim() ? partial.name.trim() : 'Untitled',
    folderId: partial.folderId ?? null,
    starred: partial.starred === true,
    trashedAt: typeof partial.trashedAt === 'number' ? partial.trashedAt : null,
    searchText: typeof partial.searchText === 'string' ? partial.searchText : '',
    data: typeof partial.data === 'string' && partial.data ? partial.data : EMPTY_SCENE,
    createdAt: typeof partial.createdAt === 'number' ? partial.createdAt : now,
    updatedAt: typeof partial.updatedAt === 'number' ? partial.updatedAt : now,
  }
}

export function createFolderRecord(partial: Partial<DrawFolder> = {}): DrawFolder {
  const now = Date.now()
  return {
    id: typeof partial.id === 'string' && partial.id ? partial.id : crypto.randomUUID(),
    name: typeof partial.name === 'string' && partial.name.trim() ? partial.name.trim() : 'Untitled folder',
    parentId: partial.parentId ?? null,
    createdAt: typeof partial.createdAt === 'number' ? partial.createdAt : now,
    updatedAt: typeof partial.updatedAt === 'number' ? partial.updatedAt : now,
    trashedAt: typeof partial.trashedAt === 'number' ? partial.trashedAt : null,
  }
}

function isExpiredTrash(trashedAt: number | null, now: number): boolean {
  return trashedAt != null && now - trashedAt >= TRASH_RETENTION_MS
}

export async function listDrawings(): Promise<DrawDrawing[]> {
  if (!hasIndexedDb()) return []
  const db = await openDb()
  const now = Date.now()
  const all = await request(
    db.transaction(DRAWINGS).objectStore(DRAWINGS).getAll() as IDBRequest<DrawDrawing[]>,
  )
  const expired = all.filter((drawing) => isExpiredTrash(drawing.trashedAt, now))
  for (const drawing of expired) await deleteDrawingForever(drawing.id)
  return all
    .filter((drawing) => !isExpiredTrash(drawing.trashedAt, now))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function listFolders(): Promise<DrawFolder[]> {
  if (!hasIndexedDb()) return []
  const db = await openDb()
  const now = Date.now()
  const all = await request(
    db.transaction(FOLDERS).objectStore(FOLDERS).getAll() as IDBRequest<DrawFolder[]>,
  )
  for (const folder of all) {
    if (isExpiredTrash(folder.trashedAt, now)) await deleteFolderForever(folder.id)
  }
  return all
    .filter((folder) => !isExpiredTrash(folder.trashedAt, now))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function getDrawing(id: string): Promise<DrawDrawing | undefined> {
  if (!hasIndexedDb()) return undefined
  const db = await openDb()
  const drawing = await request(
    db.transaction(DRAWINGS).objectStore(DRAWINGS).get(id) as IDBRequest<DrawDrawing | undefined>,
  )
  if (!drawing || isExpiredTrash(drawing.trashedAt, Date.now())) return undefined
  return drawing
}

export async function getDrawingFiles(drawingId: string): Promise<DrawFile[]> {
  if (!hasIndexedDb()) return []
  const db = await openDb()
  const index = db.transaction(FILES).objectStore(FILES).index('drawingId')
  return request(index.getAll(IDBKeyRange.only(drawingId)) as IDBRequest<DrawFile[]>)
}

export async function putDrawing(drawing: DrawDrawing): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(DRAWINGS, 'readwrite')
  tx.objectStore(DRAWINGS).put(drawing)
  await done(tx)
}

export async function putFolder(folder: DrawFolder): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(FOLDERS, 'readwrite')
  tx.objectStore(FOLDERS).put(folder)
  await done(tx)
}

export async function saveScene(id: string, payload: DrawScenePayload): Promise<void> {
  const db = await openDb()
  const now = Date.now()
  const tx = db.transaction([DRAWINGS, FILES], 'readwrite')
  const drawing = await request(tx.objectStore(DRAWINGS).get(id) as IDBRequest<DrawDrawing | undefined>)
  if (!drawing || drawing.trashedAt != null) return
  tx.objectStore(DRAWINGS).put({
    ...drawing,
    data: payload.data,
    searchText: payload.searchText,
    updatedAt: now,
  })
  const existing = await request(
    tx.objectStore(FILES).index('drawingId').getAll(IDBKeyRange.only(id)) as IDBRequest<DrawFile[]>,
  )
  const nextIds = new Set(payload.files.map((file) => file.fileId))
  for (const file of existing) {
    if (!nextIds.has(file.fileId)) tx.objectStore(FILES).delete([id, file.fileId])
  }
  for (const file of payload.files) {
    tx.objectStore(FILES).put({ ...file, drawingId: id, createdAt: file.createdAt || now })
  }
  await done(tx)
}

export async function trashDrawing(id: string): Promise<void> {
  const drawing = await getDrawing(id)
  if (!drawing || drawing.trashedAt != null) return
  await putDrawing({ ...drawing, trashedAt: Date.now(), starred: false })
}

export async function restoreDrawing(id: string, folders: DrawFolder[]): Promise<void> {
  const drawing = await getDrawing(id)
  if (!drawing || drawing.trashedAt == null) return
  const folder = drawing.folderId ? folders.find((entry) => entry.id === drawing.folderId) : null
  const folderGone = !folder || folder.trashedAt != null
  await putDrawing({ ...drawing, trashedAt: null, folderId: folderGone ? null : drawing.folderId })
}

export async function deleteDrawingForever(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([DRAWINGS, FILES], 'readwrite')
  tx.objectStore(DRAWINGS).delete(id)
  const files = await request(
    tx.objectStore(FILES).index('drawingId').getAll(IDBKeyRange.only(id)) as IDBRequest<DrawFile[]>,
  )
  for (const file of files) tx.objectStore(FILES).delete([file.drawingId, file.fileId])
  await done(tx)
}

export async function duplicateDrawing(id: string): Promise<DrawDrawing | undefined> {
  const drawing = await getDrawing(id)
  if (!drawing || drawing.trashedAt != null) return undefined
  const files = await getDrawingFiles(id)
  const copy = createDrawingRecord({
    name: `${drawing.name} (copy)`,
    folderId: drawing.folderId,
    data: drawing.data,
    searchText: drawing.searchText,
  })
  await putDrawing(copy)
  if (files.length > 0) {
    const db = await openDb()
    const tx = db.transaction(FILES, 'readwrite')
    for (const file of files) {
      tx.objectStore(FILES).put({ ...file, drawingId: copy.id, createdAt: Date.now() })
    }
    await done(tx)
  }
  return copy
}

export async function trashFolderTree(id: string, folders: DrawFolder[], drawings: DrawDrawing[]): Promise<void> {
  const ids = descendantFolderIds(folders, id)
  const now = Date.now()
  for (const folder of folders) {
    if (ids.includes(folder.id) && folder.trashedAt == null) {
      await putFolder({ ...folder, trashedAt: now })
    }
  }
  for (const drawing of drawings) {
    if (drawing.folderId && ids.includes(drawing.folderId) && drawing.trashedAt == null) {
      await putDrawing({ ...drawing, trashedAt: now, starred: false })
    }
  }
}

export async function restoreFolder(id: string, folders: DrawFolder[]): Promise<void> {
  const folder = folders.find((entry) => entry.id === id)
  if (!folder || folder.trashedAt == null) return
  const parent = folder.parentId ? folders.find((entry) => entry.id === folder.parentId) : null
  const parentGone = Boolean(folder.parentId) && (!parent || parent.trashedAt != null)
  await putFolder({ ...folder, trashedAt: null, parentId: parentGone ? null : folder.parentId })
}

export async function deleteFolderForever(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(FOLDERS, 'readwrite')
  tx.objectStore(FOLDERS).delete(id)
  await done(tx)
}

export async function getLibraryItems(): Promise<unknown[]> {
  if (!hasIndexedDb()) return []
  const db = await openDb()
  const row = await request(
    db.transaction(LIBRARY).objectStore(LIBRARY).get('library') as IDBRequest<DrawLibraryRow | undefined>,
  )
  return Array.isArray(row?.items) ? row.items : []
}

export async function saveLibraryItems(
  items: readonly unknown[],
  options?: { notify?: boolean },
): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(LIBRARY, 'readwrite')
  tx.objectStore(LIBRARY).put({
    id: 'library',
    items: [...items],
    updatedAt: Date.now(),
  } satisfies DrawLibraryRow)
  await done(tx)
  if (options?.notify !== false) notifyLibraryChanged()
}

export async function addLibraryItems(
  incoming: readonly unknown[],
): Promise<{ added: number; total: number }> {
  const existing = await getLibraryItems()
  const merged = mergeDrawLibraryItems(existing, incoming)
  const added = Math.max(0, merged.length - existing.length)
  await saveLibraryItems(merged)
  return { added, total: merged.length }
}

export interface InstalledDrawLibrary {
  added: number
  total: number
  incoming: number
}

export async function installPendingLibrary(): Promise<InstalledDrawLibrary | null> {
  const pending = await readPendingLibrary()
  if (!pending) return null
  const items = parseLibraryJson(pending.json)
  await clearPendingLibrary()
  const result = await addLibraryItems(items)
  return { ...result, incoming: pending.incoming ?? items.length }
}

export async function resolveOpenDrawTarget(preferredId?: string | null): Promise<string> {
  if (preferredId) {
    const preferred = await getDrawing(preferredId)
    if (preferred && preferred.trashedAt == null) return preferred.id
  }
  const lastId = await getLastDrawingId()
  if (lastId) {
    const last = await getDrawing(lastId)
    if (last && last.trashedAt == null) return last.id
  }
  const recent = (await listDrawings()).find((drawing) => drawing.trashedAt == null)
  if (recent) return recent.id
  const created = createDrawingRecord()
  await putDrawing(created)
  await setLastDrawingId(created.id)
  return created.id
}

async function readMeta(): Promise<DrawMetaRow> {
  if (!hasIndexedDb()) return { id: 'meta', lastDrawingId: null }
  const db = await openDb()
  const row = await request(
    db.transaction(META).objectStore(META).get('meta') as IDBRequest<DrawMetaRow | undefined>,
  )
  return row ?? { id: 'meta', lastDrawingId: null }
}

async function writeMeta(patch: Partial<Omit<DrawMetaRow, 'id'>>): Promise<void> {
  const current = await readMeta()
  const db = await openDb()
  const tx = db.transaction(META, 'readwrite')
  tx.objectStore(META).put({ ...current, ...patch, id: 'meta' } satisfies DrawMetaRow)
  await done(tx)
}

export async function getLastDrawingId(): Promise<string | null> {
  return (await readMeta()).lastDrawingId ?? null
}

export async function setLastDrawingId(lastDrawingId: string | null): Promise<void> {
  await writeMeta({ lastDrawingId })
}

export async function isSamplesSeeded(): Promise<boolean> {
  if (!hasIndexedDb()) return true
  return (await readMeta()).samplesSeeded === true
}

export async function markSamplesSeeded(): Promise<void> {
  await writeMeta({ samplesSeeded: true })
}

function drawingNameFromPageKey(pageKey: string, name: string): string {
  const trimmed = name.trim()
  if (trimmed) return trimmed
  try {
    return new URL(pageKey).hostname || 'Page drawing'
  } catch {
    return pageKey || 'Page drawing'
  }
}

export async function getOrCreatePageDrawing(pageKey: string, name = ''): Promise<DrawDrawing> {
  const key = pageKey.trim()
  const meta = await readMeta()
  const mapped = key ? meta.pageDrawings?.[key] : undefined
  if (mapped) {
    const existing = await getDrawing(mapped)
    if (existing) return existing
  }
  const drawing = createDrawingRecord({
    name: drawingNameFromPageKey(key, name),
    data: EMPTY_PAGE_SCENE,
  })
  await putDrawing(drawing)
  await writeMeta({
    pageDrawings: { ...(meta.pageDrawings ?? {}), ...(key ? { [key]: drawing.id } : {}) },
    lastDrawingId: drawing.id,
  })
  return drawing
}

export function descendantFolderIds(folders: DrawFolder[], id: string): string[] {
  const children = folders.filter((folder) => folder.parentId === id)
  return [id, ...children.flatMap((folder) => descendantFolderIds(folders, folder.id))]
}

export async function resetDrawStoreForTests(): Promise<void> {
  if (dbPromise) {
    try {
      ;(await dbPromise).close()
    } catch {
      // Ignore a failed open so tests can still drop the database.
    }
    dbPromise = null
  }
  if (typeof indexedDB === 'undefined') return
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}
