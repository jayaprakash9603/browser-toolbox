import { beforeEach, describe, expect, it } from 'vitest'

import { createEmptyDocument, type MindMapDocument } from '@/core/mindmap'
import { diffDocuments } from '@/core/mindmap/diff'
import {
  createBackupBundle,
  isBackupText,
  parseBackupBundle,
  restoreBackupAsCopies,
} from '@/core/mindmap/backup'
import { createMap, getMap, saveMap } from '@/core/mindmap/repository'
import { restoreVersion } from '@/core/mindmap/restore'
import { resetMindMapStoreForTests } from '@/core/mindmap/store'
import { listVersions } from '@/core/mindmap/versions'

const T0 = Date.UTC(2026, 0, 1)

function mapWith(title: string, texts: string[]): MindMapDocument {
  const document = createEmptyDocument(title)
  // Random root ids would make every pair of maps look like a root replacement.
  document.root.id = 'root'
  document.root.children = texts.map((text, index) => ({ id: `t${index}`, text, children: [] }))
  return document
}

describe('diffDocuments', () => {
  it('reports added, removed, and changed topics by id', () => {
    const before = mapWith('Plan', ['Keep', 'Gone'])
    const after = mapWith('Plan', ['Keep'])
    after.root.children[0] = { ...after.root.children[0], notes: 'new note' }
    after.root.children.push({ id: 'fresh', text: 'Fresh', children: [] })
    const items = diffDocuments(before, after)
    expect(items).toContainEqual({
      kind: 'changed',
      scope: 'topic',
      label: 'Keep',
      detail: 'notes',
    })
    expect(items).toContainEqual({ kind: 'added', scope: 'topic', label: 'Fresh' })
    expect(items).toContainEqual({ kind: 'removed', scope: 'topic', label: 'Gone' })
  })

  it('reports a moved topic as changed, not as delete plus add', () => {
    const before = mapWith('Plan', ['A', 'B'])
    const after = structuredClone(before)
    const moved = after.root.children.pop()!
    after.root.children[0].children.push(moved)
    const items = diffDocuments(before, after)
    expect(items).toEqual([{ kind: 'changed', scope: 'topic', label: 'B', detail: 'moved' }])
  })

  it('reports title and empty diffs', () => {
    const before = mapWith('Old', [])
    expect(diffDocuments(before, { ...before, title: 'New' })).toEqual([
      { kind: 'changed', scope: 'map', label: 'Title', detail: 'Old → New' },
    ])
    expect(diffDocuments(before, structuredClone(before))).toEqual([])
  })
})

describe('restoreVersion, backup, and restore as copies', () => {
  beforeEach(async () => {
    await resetMindMapStoreForTests()
  })

  it('restores an older version and keeps the replaced content as a restore version', async () => {
    const record = await createMap(mapWith('v1', ['one']), T0)
    const saved = await saveMap(record.id, mapWith('v2', ['two']), record.rev, T0 + 1000)
    // Force a version of v1 to exist: the save above created the initial-state snapshot.
    const versions = await listVersions(record.id)
    const v1Version = versions.find((version) => version.title === 'v1')
    expect(v1Version).toBeDefined()

    await restoreVersion(record.id, v1Version!.id, T0 + 2000)
    const after = await getMap(record.id)
    expect(after?.title).toBe('v1')
    expect(after?.rev).toBeGreaterThan(saved.rev)
    const reasons = (await listVersions(record.id)).map((version) => version.reason)
    expect(reasons).toContain('restore')
  })

  it('rejects a version id that does not belong to the map', async () => {
    const record = await createMap(mapWith('only', []), T0)
    await expect(restoreVersion(record.id, 'missing', T0)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('round-trips a backup into new maps without touching the originals', async () => {
    const original = await createMap(mapWith('Original', ['x']), T0)
    const text = await createBackupBundle(T0 + 5000)
    expect(isBackupText(text)).toBe(true)

    const parsed = parseBackupBundle(text)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const ids = await restoreBackupAsCopies(parsed.bundle, T0 + 6000)
    expect(ids).toHaveLength(1)
    expect(ids[0]).not.toBe(original.id)
    expect((await getMap(ids[0]))?.title).toBe('Original')
    expect((await getMap(original.id))?.title).toBe('Original')
  })

  it('rejects malformed, foreign, and newer-version bundles', () => {
    expect(parseBackupBundle('not json')).toMatchObject({ ok: false })
    expect(parseBackupBundle('{"format":"other"}')).toMatchObject({ ok: false })
    expect(
      parseBackupBundle(
        JSON.stringify({ format: 'browser-toolbox-mindmap-backup', schemaVersion: 99, maps: [] }),
      ),
    ).toMatchObject({ ok: false })
  })

  it('rejects the whole bundle when one map is invalid', () => {
    const bundle = {
      format: 'browser-toolbox-mindmap-backup',
      schemaVersion: 1,
      exportedAt: new Date(T0).toISOString(),
      maps: [{ title: 'bad', document: { nope: true }, versions: [], assets: [] }],
    }
    expect(parseBackupBundle(JSON.stringify(bundle))).toMatchObject({ ok: false })
  })
})
