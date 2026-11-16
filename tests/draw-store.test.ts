import 'fake-indexeddb/auto'

import { afterEach, describe, expect, it } from 'vitest'

import { queuePendingLibrary, readPendingLibrary } from '@/core/draw/pendingLibrary'
import {
  createDrawingRecord,
  createFolderRecord,
  deleteDrawingForever,
  duplicateDrawing,
  getDrawing,
  getDrawingFiles,
  EMPTY_PAGE_SCENE,
  getLastDrawingId,
  addLibraryItems,
  getLibraryItems,
  getOrCreatePageDrawing,
  installPendingLibrary,
  resolveOpenDrawTarget,
  isSamplesSeeded,
  markSamplesSeeded,
  listDrawings,
  listFolders,
  putDrawing,
  putFolder,
  resetDrawStoreForTests,
  restoreDrawing,
  restoreFolder,
  saveLibraryItems,
  saveScene,
  setLastDrawingId,
  trashDrawing,
  trashFolderTree,
  TRASH_RETENTION_MS,
} from '@/core/draw/store'

afterEach(async () => {
  await resetDrawStoreForTests()
})

describe('draw IndexedDB store', () => {
  it('saves a drawing, scene files, and last-opened id', async () => {
    const drawing = createDrawingRecord({ id: 'd1', name: 'Map', searchText: 'hello' })
    await putDrawing(drawing)
    await saveScene('d1', {
      data: '{"elements":[]}',
      searchText: 'hello',
      files: [
        {
          drawingId: 'd1',
          fileId: 'img1',
          mimeType: 'image/png',
          dataUrl: 'data:image/png;base64,abc',
          createdAt: 1,
        },
      ],
    })
    await setLastDrawingId('d1')

    const stored = await getDrawing('d1')
    expect(stored).toEqual(expect.objectContaining({ id: 'd1', name: 'Map', searchText: 'hello' }))
    expect(stored?.data).toBe('{"elements":[]}')
    expect(await getDrawingFiles('d1')).toEqual([
      expect.objectContaining({ fileId: 'img1', dataUrl: 'data:image/png;base64,abc' }),
    ])
    expect(await getLastDrawingId()).toBe('d1')
  })

  it('replaces files that are no longer referenced', async () => {
    const drawing = createDrawingRecord({ id: 'd2', name: 'Files' })
    await putDrawing(drawing)
    await saveScene('d2', {
      data: '{}',
      searchText: '',
      files: [
        { drawingId: 'd2', fileId: 'keep', mimeType: 'image/png', dataUrl: 'data:keep', createdAt: 1 },
        { drawingId: 'd2', fileId: 'drop', mimeType: 'image/png', dataUrl: 'data:drop', createdAt: 1 },
      ],
    })
    await saveScene('d2', {
      data: '{}',
      searchText: '',
      files: [{ drawingId: 'd2', fileId: 'keep', mimeType: 'image/png', dataUrl: 'data:keep', createdAt: 1 }],
    })
    expect((await getDrawingFiles('d2')).map((file) => file.fileId)).toEqual(['keep'])
  })

  it('trashes, restores, duplicates, and permanently deletes drawings', async () => {
    const drawing = createDrawingRecord({ id: 'd3', name: 'Draft', starred: true })
    await putDrawing(drawing)
    await saveScene('d3', {
      data: '{}',
      searchText: '',
      files: [{ drawingId: 'd3', fileId: 'img', mimeType: 'image/png', dataUrl: 'data:x', createdAt: 1 }],
    })

    await trashDrawing('d3')
    expect((await getDrawing('d3'))?.trashedAt).toEqual(expect.any(Number))
    expect((await getDrawing('d3'))?.starred).toBe(false)

    await restoreDrawing('d3', [])
    expect((await getDrawing('d3'))?.trashedAt).toBeNull()

    const copy = await duplicateDrawing('d3')
    expect(copy?.name).toBe('Draft (copy)')
    expect(await getDrawingFiles(copy!.id)).toEqual([expect.objectContaining({ fileId: 'img' })])

    await deleteDrawingForever('d3')
    expect(await getDrawing('d3')).toBeUndefined()
    expect(await getDrawingFiles('d3')).toEqual([])
  })

  it('trashes a folder tree and restores a folder to the root when its parent is gone', async () => {
    const root = createFolderRecord({ id: 'root', name: 'Root' })
    const child = createFolderRecord({ id: 'child', name: 'Child', parentId: 'root' })
    const drawing = createDrawingRecord({ id: 'd4', name: 'Inside', folderId: 'child' })
    await putFolder(root)
    await putFolder(child)
    await putDrawing(drawing)

    await trashFolderTree('root', [root, child], [drawing])
    expect((await listFolders()).every((folder) => folder.trashedAt != null)).toBe(true)
    expect((await getDrawing('d4'))?.trashedAt).toEqual(expect.any(Number))

    await restoreFolder('child', [
      { ...root, trashedAt: Date.now() },
      { ...child, trashedAt: Date.now() },
    ])
    const restored = (await listFolders()).find((folder) => folder.id === 'child')
    expect(restored?.trashedAt).toBeNull()
    expect(restored?.parentId).toBeNull()
  })

  it('drops drawings left in trash past the retention window', async () => {
    const drawing = createDrawingRecord({
      id: 'old',
      name: 'Old',
      trashedAt: Date.now() - TRASH_RETENTION_MS - 1,
    })
    await putDrawing(drawing)
    expect(await listDrawings()).toEqual([])
    expect(await getDrawing('old')).toBeUndefined()
  })

  it('persists the local shape library', async () => {
    await saveLibraryItems([{ id: 'lib-1' }], { notify: false })
    expect(await getLibraryItems()).toEqual([{ id: 'lib-1' }])
  })

  it('merges unique library items and skips duplicates', async () => {
    const microservice = {
      id: 'svc',
      status: 'published' as const,
      created: 1,
      elements: [{ id: 'el-1', type: 'rectangle', versionNonce: 11 }],
    }
    const first = await addLibraryItems([microservice])
    const second = await addLibraryItems([
      microservice,
      {
        id: 'db',
        status: 'published' as const,
        created: 2,
        elements: [{ id: 'el-2', type: 'ellipse', versionNonce: 22 }],
      },
    ])
    expect(first.added).toBe(1)
    expect(second.added).toBe(1)
    expect(second.total).toBe(2)
    expect(await getLibraryItems()).toHaveLength(2)
  })

  it('installs a library queued from the libraries site', async () => {
    await queuePendingLibrary(
      JSON.stringify({
        type: 'excalidrawlib',
        version: 2,
        libraryItems: [
          {
            id: 'queued',
            status: 'published',
            created: 1,
            elements: [{ id: 'el', type: 'rectangle', versionNonce: 1 }],
          },
        ],
      }),
      'https://libraries.excalidraw.com/libraries/foo.excalidrawlib',
      1,
    )
    await expect(installPendingLibrary()).resolves.toEqual({ added: 1, total: 1, incoming: 1 })
    await expect(installPendingLibrary()).resolves.toBeNull()
    expect(await getLibraryItems()).toHaveLength(1)
  })

  it('keeps a queued library when the payload cannot be parsed', async () => {
    await queuePendingLibrary('not-json', undefined, 3)
    await expect(installPendingLibrary()).rejects.toThrow()
    expect(await readPendingLibrary()).not.toBeNull()
  })

  it('opens the last live drawing, or creates one, for Add to Excalidraw', async () => {
    const trashed = createDrawingRecord({ name: 'Gone', trashedAt: Date.now() })
    const live = createDrawingRecord({ name: 'Live', updatedAt: Date.now() + 1 })
    await putDrawing(trashed)
    await putDrawing(live)
    await setLastDrawingId(trashed.id)
    await expect(resolveOpenDrawTarget()).resolves.toBe(live.id)

    await resetDrawStoreForTests()
    const created = await resolveOpenDrawTarget()
    const listed = await listDrawings()
    expect(listed).toHaveLength(1)
    expect(created).toBe(listed[0]?.id)
    expect(await getLastDrawingId()).toBe(created)
  })

  it('keeps the sample-library flag when remembering the last drawing', async () => {
    await markSamplesSeeded()
    await setLastDrawingId('d1')
    expect(await isSamplesSeeded()).toBe(true)
    expect(await getLastDrawingId()).toBe('d1')
  })

  it('reuses one transparent drawing per page key', async () => {
    const first = await getOrCreatePageDrawing('https://example.com/app', 'Example')
    const second = await getOrCreatePageDrawing('https://example.com/app', 'Ignored')
    expect(second.id).toBe(first.id)
    expect(first.name).toBe('Example')
    expect(first.data).toBe(EMPTY_PAGE_SCENE)
    expect(await getLastDrawingId()).toBe(first.id)

    await deleteDrawingForever(first.id)
    const third = await getOrCreatePageDrawing('https://example.com/app', 'Example')
    expect(third.id).not.toBe(first.id)
    expect(third.data).toBe(EMPTY_PAGE_SCENE)
  })
})
