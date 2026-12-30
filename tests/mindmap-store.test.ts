import { beforeEach, describe, expect, it } from 'vitest'

import { createEmptyDocument, type MindMapDocument } from '@/core/mindmap'
import {
  pruneUnusedAssets,
  resolveAssetDataUri,
  sha256Hex,
  storeImageDataUri,
  assetRef,
} from '@/core/mindmap/assets'
import {
  createMap,
  deleteMapForever,
  getMap,
  listMaps,
  listTrashedMaps,
  purgeExpiredTrash,
  restoreMap,
  saveMap,
  trashMap,
  TRASH_RETENTION_MS,
} from '@/core/mindmap/repository'
import {
  MindMapStoreError,
  resetMindMapStoreForTests,
  MAPS,
  openMindMapDb,
} from '@/core/mindmap/store'
import {
  AUTO_VERSION_INTERVAL_MS,
  listVersions,
  MAX_VERSIONS_PER_MAP,
  selectVersionsToPrune,
  VERSION_MAX_AGE_MS,
  VERSION_MIN_KEEP,
} from '@/core/mindmap/versions'

const DAY = 24 * 60 * 60 * 1000
const MINUTE = 60 * 1000
const T0 = Date.UTC(2026, 0, 1)

function docWith(text: string): MindMapDocument {
  const document = createEmptyDocument('Plan')
  document.root.children = [{ id: 'a', text, children: [] }]
  return document
}

async function expectStoreError(
  promise: Promise<unknown>,
  code: string,
): Promise<MindMapStoreError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(MindMapStoreError)
    expect((error as MindMapStoreError).code).toBe(code)
    return error as MindMapStoreError
  }
  throw new Error(`expected ${code}`)
}

beforeEach(async () => {
  await resetMindMapStoreForTests()
})

describe('repository', () => {
  it('creates and reads a map at revision 1', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    expect(record.rev).toBe(1)
    const loaded = await getMap(record.id, T0)
    expect(loaded?.title).toBe('Plan')
    expect(JSON.parse(loaded?.document ?? '{}').root.children[0].text).toBe('Alpha')
  })

  it('saves with the matching revision and bumps it', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    const saved = await saveMap(record.id, docWith('Beta'), 1, T0 + MINUTE)
    expect(saved.rev).toBe(2)
    expect(saved.document).toContain('Beta')
  })

  it('rejects a stale revision with REV_CONFLICT and the current revision', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    await saveMap(record.id, docWith('Beta'), 1, T0 + MINUTE)
    const error = await expectStoreError(
      saveMap(record.id, docWith('Gamma'), 1, T0 + 2 * MINUTE),
      'REV_CONFLICT',
    )
    expect(error.currentRev).toBe(2)
    expect((await getMap(record.id, T0))?.document).toContain('Beta')
  })

  it('does not bump the revision for unchanged content', async () => {
    const document = docWith('Alpha')
    const record = await createMap(document, T0)
    const same = await saveMap(record.id, document, 1, T0 + MINUTE)
    expect(same.rev).toBe(1)
  })

  it('hides trashed maps and restores them', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    await trashMap(record.id, T0 + MINUTE)
    expect((await listMaps(T0 + MINUTE)).map((item) => item.id)).not.toContain(record.id)
    expect((await listTrashedMaps(T0 + MINUTE)).map((item) => item.id)).toContain(record.id)
    await expectStoreError(saveMap(record.id, docWith('Beta'), 1, T0 + 2 * MINUTE), 'TRASHED')
    await restoreMap(record.id, T0 + 2 * MINUTE)
    expect((await listMaps(T0 + 2 * MINUTE)).map((item) => item.id)).toContain(record.id)
  })

  it('purges trash after the 30-day retention window', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    await trashMap(record.id, T0)
    expect(await purgeExpiredTrash(T0 + TRASH_RETENTION_MS - 1)).toBe(0)
    expect(await purgeExpiredTrash(T0 + TRASH_RETENTION_MS)).toBe(1)
    expect(await getMap(record.id, T0 + TRASH_RETENTION_MS)).toBeUndefined()
  })

  it('reports NOT_FOUND for unknown maps', async () => {
    await expectStoreError(saveMap('missing', docWith('x'), 1, T0), 'NOT_FOUND')
  })

  it('deletes versions and assets with the map', async () => {
    const record = await createMap(docWith('Alpha'), T0)
    await saveMap(record.id, docWith('Beta'), 1, T0 + 10 * MINUTE)
    expect((await listVersions(record.id)).length).toBe(1)
    await deleteMapForever(record.id)
    expect(await listVersions(record.id)).toEqual([])
    const db = await openMindMapDb()
    const remaining = await new Promise<number>((resolve) => {
      const req = db.transaction(MAPS).objectStore(MAPS).count()
      req.onsuccess = () => resolve(req.result)
    })
    expect(remaining).toBe(0)
  })
})

describe('automatic versions', () => {
  it('snapshots the previous state only when the last snapshot is old enough', async () => {
    const record = await createMap(docWith('v1'), T0)
    await saveMap(record.id, docWith('v2'), 1, T0 + MINUTE)
    // The first save snapshots the initial state (v1).
    const first = await listVersions(record.id)
    expect(first).toHaveLength(1)
    expect(first[0].reason).toBe('auto')
    expect(first[0].document).toContain('v1')

    // Inside the interval, a second save adds no snapshot.
    await saveMap(record.id, docWith('v3'), 2, T0 + 2 * MINUTE)
    expect(await listVersions(record.id)).toHaveLength(1)

    // After the interval, the state before the save (v3) is snapshotted.
    await saveMap(record.id, docWith('v4'), 3, T0 + 2 * MINUTE + AUTO_VERSION_INTERVAL_MS)
    const versions = await listVersions(record.id)
    expect(versions).toHaveLength(2)
    expect(versions[0].document).toContain('v3')
  })
})

describe('selectVersionsToPrune', () => {
  const now = T0 + 100 * DAY
  const make = (count: number, ageStep: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: `v${index}`,
      createdAt: now - index * ageStep,
    }))

  it('keeps everything under the count limit when all are fresh', () => {
    expect(selectVersionsToPrune(make(10, MINUTE), now)).toEqual([])
  })

  it('caps the history at the maximum count', () => {
    const pruned = selectVersionsToPrune(make(MAX_VERSIONS_PER_MAP + 7, MINUTE), now)
    expect(pruned).toHaveLength(7)
    expect(pruned[0]).toBe(`v${MAX_VERSIONS_PER_MAP}`)
  })

  it('removes versions older than the max age beyond the minimum keep', () => {
    const versions = [
      { id: 'new1', createdAt: now },
      { id: 'new2', createdAt: now - MINUTE },
      { id: 'new3', createdAt: now - 2 * MINUTE },
      { id: 'new4', createdAt: now - 3 * MINUTE },
      { id: 'new5', createdAt: now - 4 * MINUTE },
      { id: 'old', createdAt: now - VERSION_MAX_AGE_MS },
    ]
    expect(selectVersionsToPrune(versions, now)).toEqual(['old'])
  })

  it('always keeps the newest minimum versions even when they are old', () => {
    const versions = Array.from({ length: VERSION_MIN_KEEP }, (_, index) => ({
      id: `o${index}`,
      createdAt: now - VERSION_MAX_AGE_MS * 2 - index,
    }))
    expect(selectVersionsToPrune(versions, now)).toEqual([])
  })
})

describe('assets', () => {
  const pngBase64 = 'iVBORw0KGgo='
  const dataUri = `data:image/png;base64,${pngBase64}`

  it('hashes with SHA-256', async () => {
    const bytes = new TextEncoder().encode('abc')
    expect(await sha256Hex(bytes)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  it('stores identical images once and resolves them back', async () => {
    const first = await storeImageDataUri('map-1', dataUri, T0)
    const second = await storeImageDataUri('map-1', dataUri, T0 + MINUTE)
    expect(first).toBe(second)
    expect(first).toMatch(/^asset:[a-f0-9]{64}$/)
    expect(await resolveAssetDataUri('map-1', first)).toBe(dataUri)
  })

  it('rejects SVG and other non-allowlisted image types', async () => {
    await expectStoreError(
      storeImageDataUri('map-1', 'data:image/svg+xml;base64,PHN2Zz4='),
      'INVALID',
    )
  })

  it('prunes assets no kept document references', async () => {
    const kept = await storeImageDataUri('map-2', dataUri, T0)
    const unused = await storeImageDataUri('map-2', 'data:image/gif;base64,R0lGODlh', T0)
    const document = docWith('x')
    document.root.children = [{ id: 'img', text: 'i', children: [], image: { src: kept } }]
    expect(await pruneUnusedAssets('map-2', [document])).toBe(1)
    expect(await resolveAssetDataUri('map-2', kept)).toBeDefined()
    expect(await resolveAssetDataUri('map-2', unused)).toBeUndefined()
    expect(assetRef('a'.repeat(64))).toBe(`asset:${'a'.repeat(64)}`)
  })
})
