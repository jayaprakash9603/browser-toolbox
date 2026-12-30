import {
  done,
  MAPS,
  openMindMapDb,
  request,
  VERSIONS,
  type MindMapRecord,
  type MindMapVersionRecord,
} from './store'

export const AUTO_VERSION_INTERVAL_MS = 5 * 60 * 1000
export const MAX_VERSIONS_PER_MAP = 50
/** The newest versions are kept regardless of age, so a quick edit burst cannot wipe history. */
export const VERSION_MIN_KEEP = 5
export const VERSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

export interface VersionKey {
  id: string
  createdAt: number
}

/**
 * Pure retention policy. Returns the ids to delete.
 * Keeps the newest VERSION_MIN_KEEP; beyond that keeps versions younger than the max age,
 * up to MAX_VERSIONS_PER_MAP in total.
 */
export function selectVersionsToPrune(versions: readonly VersionKey[], now: number): string[] {
  const newestFirst = [...versions].sort((a, b) => b.createdAt - a.createdAt)
  const prune: string[] = []
  newestFirst.forEach((version, index) => {
    if (index < VERSION_MIN_KEEP) return
    const tooOld = now - version.createdAt >= VERSION_MAX_AGE_MS
    const overCount = index >= MAX_VERSIONS_PER_MAP
    if (tooOld || overCount) prune.push(version.id)
  })
  return prune
}

/**
 * Adds an automatic snapshot of `current` (the state before a save) when the last snapshot is
 * older than AUTO_VERSION_INTERVAL_MS, then applies retention. Runs inside the caller's transaction.
 */
export async function snapshotIfDue(
  tx: IDBTransaction,
  current: MindMapRecord,
  now: number,
): Promise<boolean> {
  const store = tx.objectStore(VERSIONS)
  const existing = await request(
    store.index('mapId').getAll(IDBKeyRange.only(current.id)) as IDBRequest<MindMapVersionRecord[]>,
  )
  const latest = existing.reduce((max, version) => Math.max(max, version.createdAt), -Infinity)
  if (latest !== -Infinity && now - latest < AUTO_VERSION_INTERVAL_MS) return false

  const snapshot: MindMapVersionRecord = {
    id: crypto.randomUUID(),
    mapId: current.id,
    rev: current.rev,
    title: current.title,
    document: current.document,
    bytes: current.bytes,
    reason: 'auto',
    createdAt: now,
  }
  store.put(snapshot)
  const toPrune = selectVersionsToPrune([...existing, snapshot], now)
  for (const id of toPrune) store.delete(id)
  return true
}

/**
 * Stores the map's current content as a version right now (no interval check), then applies retention.
 * Used before destructive actions such as an import replace. Returns the new version id, or null
 * when the map does not exist.
 */
export async function recordVersion(
  mapId: string,
  reason: MindMapVersionRecord['reason'],
  now: number,
): Promise<string | null> {
  const db = await openMindMapDb()
  const tx = db.transaction([MAPS, VERSIONS], 'readwrite')
  const current = await request(
    tx.objectStore(MAPS).get(mapId) as IDBRequest<MindMapRecord | undefined>,
  )
  if (!current) return null
  const store = tx.objectStore(VERSIONS)
  const existing = await request(
    store.index('mapId').getAll(IDBKeyRange.only(mapId)) as IDBRequest<MindMapVersionRecord[]>,
  )
  const snapshot: MindMapVersionRecord = {
    id: crypto.randomUUID(),
    mapId,
    rev: current.rev,
    title: current.title,
    document: current.document,
    bytes: current.bytes,
    reason,
    createdAt: now,
  }
  store.put(snapshot)
  for (const id of selectVersionsToPrune([...existing, snapshot], now)) store.delete(id)
  await done(tx)
  return snapshot.id
}

export async function listVersions(mapId: string): Promise<MindMapVersionRecord[]> {
  const db = await openMindMapDb()
  const all = await request(
    db
      .transaction(VERSIONS)
      .objectStore(VERSIONS)
      .index('mapId')
      .getAll(IDBKeyRange.only(mapId)) as IDBRequest<MindMapVersionRecord[]>,
  )
  return all.sort((a, b) => b.createdAt - a.createdAt)
}
