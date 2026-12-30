import { LIMITS } from './limits'
import {
  ASSETS,
  done,
  MindMapStoreError,
  openMindMapDb,
  request,
  type MindMapAssetRecord,
} from './store'
import type { MindMapDocument, MindMapTopic } from './types'

export const ASSET_REF_PREFIX = 'asset:'
const ASSET_REF = /^asset:([a-f0-9]{64})$/
const DATA_IMAGE = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/

export function assetRef(hash: string): string {
  return `${ASSET_REF_PREFIX}${hash}`
}

export function assetRecordId(mapId: string, hash: string): string {
  return `${mapId}:${hash}`
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

/**
 * Stores a PNG/JPEG/WEBP/GIF data URI as a per-map asset and returns `asset:<sha256>`.
 * Identical bytes in the same map are stored once.
 */
export async function storeImageDataUri(
  mapId: string,
  dataUri: string,
  now = Date.now(),
): Promise<string> {
  const match = DATA_IMAGE.exec(dataUri)
  if (!match) {
    throw new MindMapStoreError(
      'INVALID',
      'Only PNG, JPEG, WEBP, and GIF images can be stored in a mind map.',
    )
  }
  const bytes = decodeBase64(match[2])
  if (bytes.byteLength > LIMITS.maxImageBytes) {
    throw new MindMapStoreError('INVALID', 'Images must be 1 MB or smaller.')
  }
  const hash = await sha256Hex(bytes)
  const id = assetRecordId(mapId, hash)
  const db = await openMindMapDb()
  const tx = db.transaction(ASSETS, 'readwrite')
  const existing = await request(
    tx.objectStore(ASSETS).get(id) as IDBRequest<MindMapAssetRecord | undefined>,
  )
  if (!existing) {
    const record: MindMapAssetRecord = {
      id,
      mapId,
      hash,
      mime: match[1],
      base64: match[2],
      bytes: bytes.byteLength,
      createdAt: now,
    }
    tx.objectStore(ASSETS).put(record)
  }
  await done(tx)
  return assetRef(hash)
}

/** Returns a data URI for an `asset:<sha256>` reference, or undefined when the asset is missing. */
export async function resolveAssetDataUri(mapId: string, ref: string): Promise<string | undefined> {
  const match = ASSET_REF.exec(ref)
  if (!match) return undefined
  const db = await openMindMapDb()
  const record = await request(
    db.transaction(ASSETS).objectStore(ASSETS).get(assetRecordId(mapId, match[1])) as IDBRequest<
      MindMapAssetRecord | undefined
    >,
  )
  return record ? `data:${record.mime};base64,${record.base64}` : undefined
}

function walkTopics(topic: MindMapTopic, visit: (topic: MindMapTopic) => void): void {
  visit(topic)
  for (const child of topic.children) walkTopics(child, visit)
}

/** Asset hashes referenced by one document. */
export function collectAssetHashes(document: MindMapDocument): Set<string> {
  const hashes = new Set<string>()
  walkTopics(document.root, (topic) => {
    const match = topic.image ? ASSET_REF.exec(topic.image.src) : null
    if (match) hashes.add(match[1])
  })
  return hashes
}

/**
 * Deletes assets of `mapId` that no kept document references. Pass every document that must
 * stay restorable (the current map plus all versions), otherwise restoring a version can break.
 */
export async function pruneUnusedAssets(
  mapId: string,
  documents: readonly MindMapDocument[],
): Promise<number> {
  const referenced = new Set<string>()
  for (const document of documents)
    for (const hash of collectAssetHashes(document)) referenced.add(hash)
  const db = await openMindMapDb()
  const tx = db.transaction(ASSETS, 'readwrite')
  const store = tx.objectStore(ASSETS)
  const owned = await request(
    store.index('mapId').getAll(IDBKeyRange.only(mapId)) as IDBRequest<MindMapAssetRecord[]>,
  )
  let removed = 0
  for (const asset of owned) {
    if (referenced.has(asset.hash)) continue
    store.delete(asset.id)
    removed += 1
  }
  await done(tx)
  return removed
}
