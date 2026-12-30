/**
 * Raw IndexedDB access for mind maps. Modeled on src/core/draw/store.ts; kept separate so the
 * Draw store is untouched.
 */
export const MINDMAP_DB_NAME = 'one-panel-mindmap'
const DB_VERSION = 1

export const MAPS = 'maps'
export const VERSIONS = 'versions'
export const ASSETS = 'assets'
export const META = 'meta'

export type MindMapStoreErrorCode =
  'NOT_FOUND' | 'REV_CONFLICT' | 'TRASHED' | 'QUOTA' | 'INVALID' | 'UNAVAILABLE'

/** Thrown by repository writes. `currentRev` is set for REV_CONFLICT so callers can reload. */
export class MindMapStoreError extends Error {
  readonly code: MindMapStoreErrorCode
  readonly currentRev?: number

  constructor(code: MindMapStoreErrorCode, message: string, currentRev?: number) {
    super(message)
    this.name = 'MindMapStoreError'
    this.code = code
    this.currentRev = currentRev
  }
}

export interface MindMapRecord {
  id: string
  title: string
  /** Monotonic revision. Writers must pass the revision they read (optimistic concurrency). */
  rev: number
  /** Canonical JSON of the MindMapDocument. */
  document: string
  bytes: number
  createdAt: number
  updatedAt: number
  trashedAt: number | null
}

export type VersionReason = 'auto' | 'manual' | 'import' | 'restore' | 'pre-import'

export interface MindMapVersionRecord {
  id: string
  mapId: string
  rev: number
  title: string
  document: string
  bytes: number
  reason: VersionReason
  createdAt: number
}

export interface MindMapAssetRecord {
  /** `${mapId}:${sha256}` */
  id: string
  mapId: string
  hash: string
  mime: string
  base64: string
  bytes: number
  createdAt: number
}

export interface MindMapMetaRecord {
  id: 'meta'
  lastMapId: string | null
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined'
}

let dbPromise: Promise<IDBDatabase> | null = null

export function openMindMapDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(MINDMAP_DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(MAPS)) {
        db.createObjectStore(MAPS, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
      }
      if (!db.objectStoreNames.contains(VERSIONS)) {
        const versions = db.createObjectStore(VERSIONS, { keyPath: 'id' })
        versions.createIndex('mapId', 'mapId')
      }
      if (!db.objectStoreNames.contains(ASSETS)) {
        const assets = db.createObjectStore(ASSETS, { keyPath: 'id' })
        assets.createIndex('mapId', 'mapId')
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(toStoreError(req.error))
    }
  })
  return dbPromise
}

export function toStoreError(error: unknown): MindMapStoreError {
  if (error instanceof MindMapStoreError) return error
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new MindMapStoreError(
      'QUOTA',
      'Browser storage is full. Free space or delete old maps and try again.',
    )
  }
  const message = error instanceof Error ? error.message : 'Mind map storage is unavailable.'
  return new MindMapStoreError('UNAVAILABLE', message)
}

export function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(toStoreError(tx.error))
    tx.onabort = () => reject(toStoreError(tx.error))
  })
}

export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(toStoreError(req.error))
  })
}

/** Test-only: closes and deletes the database so each test starts empty. */
export async function resetMindMapStoreForTests(): Promise<void> {
  if (dbPromise) {
    try {
      ;(await dbPromise).close()
    } catch {
      // A failed open still lets the database be dropped.
    }
    dbPromise = null
  }
  if (!isIndexedDbAvailable()) return
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MINDMAP_DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}
