/**
 * Backup bundle: every live map with its versions and image assets, as one JSON file.
 * Restoring always creates new maps, so a bundle never overwrites what is already on the device.
 */
import { assetRecordId } from './assets'
import { parseMindMapText } from './parse'
import { createMap, listMaps } from './repository'
import {
  ASSETS,
  done,
  openMindMapDb,
  request,
  VERSIONS,
  type MindMapAssetRecord,
  type MindMapVersionRecord,
} from './store'
import type { MindMapDocument } from './types'
import { listVersions } from './versions'

export const BACKUP_FORMAT = 'browser-toolbox-mindmap-backup'
export const BACKUP_SCHEMA_VERSION = 1
/** Refuse absurdly large files before parsing them. */
export const MAX_BACKUP_CHARS = 50 * 1024 * 1024

export interface BackupAsset {
  hash: string
  mime: string
  base64: string
}

export interface BackupVersion {
  reason: MindMapVersionRecord['reason']
  createdAt: number
  title: string
  document: unknown
}

export interface BackupMap {
  title: string
  document: unknown
  versions: BackupVersion[]
  assets: BackupAsset[]
}

export interface BackupBundle {
  format: typeof BACKUP_FORMAT
  schemaVersion: typeof BACKUP_SCHEMA_VERSION
  exportedAt: string
  maps: BackupMap[]
}

export async function createBackupBundle(now = Date.now()): Promise<string> {
  const maps: BackupMap[] = []
  for (const record of await listMaps(now)) {
    const versions = await listVersions(record.id)
    const db = await openMindMapDb()
    const assets = await request(
      db
        .transaction(ASSETS)
        .objectStore(ASSETS)
        .index('mapId')
        .getAll(IDBKeyRange.only(record.id)) as IDBRequest<MindMapAssetRecord[]>,
    )
    maps.push({
      title: record.title,
      document: JSON.parse(record.document) as unknown,
      versions: versions.map((version) => ({
        reason: version.reason,
        createdAt: version.createdAt,
        title: version.title,
        document: JSON.parse(version.document) as unknown,
      })),
      assets: assets.map((asset) => ({ hash: asset.hash, mime: asset.mime, base64: asset.base64 })),
    })
  }
  const bundle: BackupBundle = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date(now).toISOString(),
    maps,
  }
  return `${JSON.stringify(bundle, null, 2)}\n`
}

/** True when the text looks like a backup bundle. Cheap check, used to pick the import path. */
export function isBackupText(text: string): boolean {
  return (
    text.includes(`"format": "${BACKUP_FORMAT}"`) || text.includes(`"format":"${BACKUP_FORMAT}"`)
  )
}

export type BackupParseResult =
  { ok: true; bundle: BackupBundle; documents: MindMapDocument[] } | { ok: false; message: string }

/** Validates every map in the bundle. All maps must pass; nothing is written here. */
export function parseBackupBundle(text: string): BackupParseResult {
  if (text.length > MAX_BACKUP_CHARS)
    return { ok: false, message: 'This backup is too large to open.' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, message: 'This backup is not valid JSON.' }
  }
  const bundle = raw as Partial<BackupBundle>
  if (bundle.format !== BACKUP_FORMAT)
    return { ok: false, message: 'This is not a mind map backup.' }
  if (bundle.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return { ok: false, message: 'This backup was made by a newer version of the app.' }
  }
  if (!Array.isArray(bundle.maps)) return { ok: false, message: 'The backup has no maps.' }

  const documents: MindMapDocument[] = []
  for (const [index, map] of (bundle.maps as BackupMap[]).entries()) {
    const parsed = parseMindMapText(JSON.stringify(map.document), { format: 'json' })
    if (!parsed.ok) {
      return {
        ok: false,
        message: `Map ${index + 1} is invalid: ${parsed.errors[0]?.message ?? 'unknown error'}`,
      }
    }
    documents.push(parsed.document)
  }
  return { ok: true, bundle: bundle as BackupBundle, documents }
}

/** Creates a new map for each bundle entry, with its versions and assets. Returns the new ids. */
export async function restoreBackupAsCopies(
  bundle: BackupBundle,
  now = Date.now(),
): Promise<string[]> {
  const ids: string[] = []
  for (const [index, map] of bundle.maps.entries()) {
    const parsed = parseMindMapText(JSON.stringify(map.document), { format: 'json' })
    if (!parsed.ok) throw new Error(`Map ${index + 1} is invalid.`)
    const record = await createMap(parsed.document, now)
    ids.push(record.id)

    const db = await openMindMapDb()
    const tx = db.transaction([VERSIONS, ASSETS], 'readwrite')
    for (const version of map.versions) {
      const json = JSON.stringify(version.document)
      const row: MindMapVersionRecord = {
        id: crypto.randomUUID(),
        mapId: record.id,
        rev: 0,
        title: version.title,
        document: json,
        bytes: new TextEncoder().encode(json).length,
        reason: version.reason,
        createdAt: version.createdAt,
      }
      tx.objectStore(VERSIONS).put(row)
    }
    for (const asset of map.assets) {
      const bytes = Math.floor((asset.base64.length * 3) / 4)
      const row: MindMapAssetRecord = {
        id: assetRecordId(record.id, asset.hash),
        mapId: record.id,
        hash: asset.hash,
        mime: asset.mime,
        base64: asset.base64,
        bytes,
        createdAt: now,
      }
      tx.objectStore(ASSETS).put(row)
    }
    await done(tx)
  }
  return ids
}
