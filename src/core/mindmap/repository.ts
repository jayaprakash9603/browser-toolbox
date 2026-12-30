import { LIMITS } from './limits'
import {
  ASSETS,
  MAPS,
  META,
  MindMapStoreError,
  VERSIONS,
  done,
  isIndexedDbAvailable,
  openMindMapDb,
  request,
  utf8Bytes,
  type MindMapMetaRecord,
  type MindMapRecord,
} from './store'
import { snapshotIfDue } from './versions'
import type { MindMapDocument } from './types'

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

function titleOf(document: MindMapDocument): string {
  return document.title?.trim() || document.root.text
}

/** Serializes a document, rejecting anything over the input limit. */
export function serializeDocument(document: MindMapDocument): { json: string; bytes: number } {
  const json = JSON.stringify(document)
  const bytes = utf8Bytes(json)
  if (bytes > LIMITS.maxInputBytes) {
    throw new MindMapStoreError(
      'INVALID',
      `The mind map is larger than ${LIMITS.maxInputBytes / (1024 * 1024)} MB.`,
    )
  }
  return { json, bytes }
}

function isExpiredTrash(record: Pick<MindMapRecord, 'trashedAt'>, now: number): boolean {
  return record.trashedAt != null && now - record.trashedAt >= TRASH_RETENTION_MS
}

/** Permanently deletes trashed maps older than the retention window, with their versions and assets. */
export async function purgeExpiredTrash(now = Date.now()): Promise<number> {
  if (!isIndexedDbAvailable()) return 0
  const db = await openMindMapDb()
  const all = await request(
    db.transaction(MAPS).objectStore(MAPS).getAll() as IDBRequest<MindMapRecord[]>,
  )
  const expired = all.filter((record) => isExpiredTrash(record, now))
  for (const record of expired) await deleteMapForever(record.id)
  return expired.length
}

/** Lists live maps (trash excluded) and purges expired trash first. */
export async function listMaps(now = Date.now()): Promise<MindMapRecord[]> {
  if (!isIndexedDbAvailable()) return []
  await purgeExpiredTrash(now)
  const db = await openMindMapDb()
  const all = await request(
    db.transaction(MAPS).objectStore(MAPS).getAll() as IDBRequest<MindMapRecord[]>,
  )
  return all.filter((record) => record.trashedAt == null).sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Lists trashed maps still inside the retention window. */
export async function listTrashedMaps(now = Date.now()): Promise<MindMapRecord[]> {
  if (!isIndexedDbAvailable()) return []
  await purgeExpiredTrash(now)
  const db = await openMindMapDb()
  const all = await request(
    db.transaction(MAPS).objectStore(MAPS).getAll() as IDBRequest<MindMapRecord[]>,
  )
  return all
    .filter((record) => record.trashedAt != null)
    .sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0))
}

export async function getMap(id: string, now = Date.now()): Promise<MindMapRecord | undefined> {
  if (!isIndexedDbAvailable()) return undefined
  const db = await openMindMapDb()
  const record = await request(
    db.transaction(MAPS).objectStore(MAPS).get(id) as IDBRequest<MindMapRecord | undefined>,
  )
  if (!record || isExpiredTrash(record, now)) return undefined
  return record
}

export async function createMap(
  document: MindMapDocument,
  now = Date.now(),
): Promise<MindMapRecord> {
  const { json, bytes } = serializeDocument(document)
  const record: MindMapRecord = {
    id: crypto.randomUUID(),
    title: titleOf(document),
    rev: 1,
    document: json,
    bytes,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
  }
  const db = await openMindMapDb()
  const tx = db.transaction(MAPS, 'readwrite')
  tx.objectStore(MAPS).put(record)
  await done(tx)
  await setLastMapId(record.id)
  return record
}

/**
 * Saves a document if `expectedRev` still matches the stored revision.
 * A mismatch throws REV_CONFLICT with the current revision, so the caller can reload instead of overwriting.
 * Identical content returns the stored record without bumping the revision.
 */
export async function saveMap(
  id: string,
  document: MindMapDocument,
  expectedRev: number,
  now = Date.now(),
): Promise<MindMapRecord> {
  const { json, bytes } = serializeDocument(document)
  const db = await openMindMapDb()
  const tx = db.transaction([MAPS, VERSIONS], 'readwrite')
  const current = await request(
    tx.objectStore(MAPS).get(id) as IDBRequest<MindMapRecord | undefined>,
  )
  if (!current) throw new MindMapStoreError('NOT_FOUND', 'This mind map no longer exists.')
  if (current.trashedAt != null)
    throw new MindMapStoreError('TRASHED', 'This mind map is in the trash.')
  if (current.rev !== expectedRev) {
    throw new MindMapStoreError(
      'REV_CONFLICT',
      'This mind map changed in another window. Reload to see the latest version.',
      current.rev,
    )
  }
  if (current.document === json) return current

  await snapshotIfDue(tx, current, now)
  const next: MindMapRecord = {
    ...current,
    title: titleOf(document),
    document: json,
    bytes,
    rev: current.rev + 1,
    updatedAt: now,
  }
  tx.objectStore(MAPS).put(next)
  await done(tx)
  return next
}

export async function trashMap(id: string, now = Date.now()): Promise<void> {
  const db = await openMindMapDb()
  const tx = db.transaction(MAPS, 'readwrite')
  const store = tx.objectStore(MAPS)
  const current = await request(store.get(id) as IDBRequest<MindMapRecord | undefined>)
  if (current && current.trashedAt == null) store.put({ ...current, trashedAt: now })
  await done(tx)
}

export async function restoreMap(id: string, now = Date.now()): Promise<void> {
  const db = await openMindMapDb()
  const tx = db.transaction(MAPS, 'readwrite')
  const store = tx.objectStore(MAPS)
  const current = await request(store.get(id) as IDBRequest<MindMapRecord | undefined>)
  if (current && current.trashedAt != null && !isExpiredTrash(current, now)) {
    store.put({ ...current, trashedAt: null, updatedAt: now })
  }
  await done(tx)
}

/** Deletes a map with its versions and assets in one transaction. */
export async function deleteMapForever(id: string): Promise<void> {
  const db = await openMindMapDb()
  const tx = db.transaction([MAPS, VERSIONS, ASSETS], 'readwrite')
  tx.objectStore(MAPS).delete(id)
  const versions = await request(
    tx.objectStore(VERSIONS).index('mapId').getAllKeys(IDBKeyRange.only(id)) as IDBRequest<
      IDBValidKey[]
    >,
  )
  for (const key of versions) tx.objectStore(VERSIONS).delete(key)
  const assets = await request(
    tx.objectStore(ASSETS).index('mapId').getAllKeys(IDBKeyRange.only(id)) as IDBRequest<
      IDBValidKey[]
    >,
  )
  for (const key of assets) tx.objectStore(ASSETS).delete(key)
  await done(tx)
}

async function readMeta(): Promise<MindMapMetaRecord> {
  const db = await openMindMapDb()
  const row = await request(
    db.transaction(META).objectStore(META).get('meta') as IDBRequest<MindMapMetaRecord | undefined>,
  )
  return row ?? { id: 'meta', lastMapId: null }
}

export async function getLastMapId(): Promise<string | null> {
  if (!isIndexedDbAvailable()) return null
  return (await readMeta()).lastMapId
}

export async function setLastMapId(lastMapId: string | null): Promise<void> {
  const db = await openMindMapDb()
  const tx = db.transaction(META, 'readwrite')
  tx.objectStore(META).put({ id: 'meta', lastMapId } satisfies MindMapMetaRecord)
  await done(tx)
}
