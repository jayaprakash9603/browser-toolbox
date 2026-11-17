import { describe, expect, it, vi } from 'vitest'

import { extractSceneText, findInScene, sceneText } from '@excaliself/features/drawings/search'

import {
  drawPageUrl,
  openDrawForLibrary,
  dottedInkForPaper,
  dottedPaperFill,
  pageDrawCanvasBackground,
  pageDrawGridModeEnabled,
  pageDrawShowsDottedCanvas,
  pageDrawKeyFromUrl,
  pageDrawOverlayUrl,
  readDrawDottedCanvas,
  readPageDrawSeeThrough,
  toolboxDrawUrl,
  withOpenLibraryQuery,
  writeDrawDottedCanvas,
  writePageDrawSeeThrough,
  type DrawDrawing,
} from '@/core/draw'
import { resetChromeMockStorage } from './setup'
import { createDrawingRecord, createFolderRecord, descendantFolderIds } from '@/core/draw/store'
import {
  childFolders,
  dataUrlByteLength,
  distinctFileNames,
  drawingIdFromSearch,
  drawingMatches,
  openLibraryFromSearch,
  formatAgo,
  galleryDrawings,
  hashString,
  parseSceneJson,
  prepareScene,
  referencedFileIds,
  sanitizeFileName,
  scenePayloadSignature,
  selectOversizedImages,
  stripExtension,
  toPersistedFiles,
  visibleDrawings,
  visibleFolders,
} from '@/tools/design/draw/logic'
import { buildSampleLibrary } from '@/tools/design/draw/samples'

function drawing(partial: Partial<DrawDrawing>): DrawDrawing {
  return {
    id: '1',
    name: 'Plan',
    folderId: null,
    starred: false,
    trashedAt: null,
    searchText: '',
    data: '{}',
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('draw scene helpers', () => {
  it('extracts live text from a scene', () => {
    expect(
      sceneText([
        { type: 'text', isDeleted: false, originalText: 'Hello  world' },
        { type: 'text', isDeleted: true, text: 'gone' },
        { type: 'rectangle' },
      ]),
    ).toBe('Hello world')
    expect(extractSceneText('{"elements":[{"type":"text","text":"Box","isDeleted":false}]}')).toBe('Box')
    expect(extractSceneText('not-json')).toBe('')
  })

  it('finds a snippet around a scene match', () => {
    expect(findInScene({ searchText: 'the quick brown fox' }, 'BROWN')).toBe('the quick brown fox')
    expect(findInScene({ searchText: 'nope' }, 'yes')).toBeNull()
  })

  it('keeps only live image file ids', () => {
    expect(
      [...referencedFileIds([
        { type: 'image', fileId: 'a', isDeleted: false },
        { type: 'image', fileId: 'b', isDeleted: true },
        { type: 'rectangle' },
      ])],
    ).toEqual(['a'])
  })

  it('persists referenced files and skips oversized new images', () => {
    const huge = `data:image/png;base64,${'A'.repeat(4_000_000)}`
    expect(dataUrlByteLength(huge)).toBeGreaterThan(2 * 1024 * 1024)
    expect(
      toPersistedFiles(
        [{ type: 'image', fileId: 'ok', isDeleted: false }],
        { ok: { mimeType: 'image/png', dataURL: 'data:image/png;base64,abc' }, extra: { dataURL: 'x' } },
      ),
    ).toEqual([
      expect.objectContaining({ fileId: 'ok', mimeType: 'image/png', dataUrl: 'data:image/png;base64,abc' }),
    ])
    expect(
      selectOversizedImages(
        [{ type: 'image', fileId: 'big', isDeleted: false }],
        { big: { dataURL: huge } },
        new Set(),
      ),
    ).toEqual(['big'])
    expect(
      selectOversizedImages(
        [{ type: 'image', fileId: 'big', isDeleted: false }],
        { big: { dataURL: huge } },
        new Set(['big']),
      ),
    ).toEqual([])
  })

  it('prepares an imported scene and marks missing images as errors', () => {
    const prepared = prepareScene({
      elements: [
        { type: 'text', text: 'Label', isDeleted: false },
        { type: 'image', fileId: 'missing', isDeleted: false },
      ],
      files: {},
    })
    expect(prepared.searchText).toBe('Label')
    expect(prepared.skippedImages).toBe(1)
    expect(JSON.parse(prepared.data).elements[1].status).toBe('error')
  })

  it('skips oversized images when preparing a scene', () => {
    const huge = `data:image/png;base64,${'A'.repeat(4_000_000)}`
    const prepared = prepareScene({
      elements: [{ type: 'image', fileId: 'big', isDeleted: false }],
      files: { big: { mimeType: 'image/png', dataURL: huge } },
    })
    expect(prepared.files).toEqual([])
    expect(prepared.skippedImages).toBe(1)
    expect(JSON.parse(prepared.data).elements[0].status).toBe('error')
  })

  it('parses a .excalidraw JSON payload for import', () => {
    const scene = parseSceneJson(
      JSON.stringify({
        type: 'excalidraw',
        version: 2,
        elements: [{ type: 'text', text: 'Imported', isDeleted: false }],
        appState: { viewBackgroundColor: '#fff' },
        files: {},
      }),
    )
    expect(scene.elements[0]).toEqual(expect.objectContaining({ type: 'text', text: 'Imported' }))
    expect(() => parseSceneJson('{"nope":true}')).toThrow(/Excalidraw scene/)
  })

  it('builds a stable payload signature', () => {
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
    expect(scenePayloadSignature('{}', [])).toBe(`${hashString('{}')}|`)
  })
})

describe('draw library filters', () => {
  const drawings = [
    drawing({ id: 'a', name: 'Alpha', searchText: 'login flow', updatedAt: 3 }),
    drawing({ id: 'b', name: 'Beta', folderId: 'f1', starred: true, updatedAt: 2 }),
    drawing({ id: 'c', name: 'Old', trashedAt: 9, searchText: 'login', updatedAt: 1 }),
  ]

  it('filters by view and query', () => {
    expect(visibleDrawings(drawings, 'all', '').map((item) => item.id)).toEqual(['a', 'b'])
    expect(visibleDrawings(drawings, 'home', '').map((item) => item.id)).toEqual(['a', 'b'])
    expect(visibleDrawings(drawings, 'starred', '').map((item) => item.id)).toEqual(['b'])
    expect(visibleDrawings(drawings, 'trash', '').map((item) => item.id)).toEqual(['c'])
    expect(visibleDrawings(drawings, 'f1', '').map((item) => item.id)).toEqual(['b'])
    expect(visibleDrawings(drawings, 'all', 'login').map((item) => item.id)).toEqual(['a'])
    expect(drawingMatches(drawings[0]!, 'ALPHA')).toBe(true)
  })

  it('caps the Home recents grid and formats relative timestamps', () => {
    const many = Array.from({ length: 10 }, (_, index) =>
      drawing({ id: String(index), name: `D${index}`, updatedAt: 10 - index }),
    )
    expect(galleryDrawings(many, 'home', '').map((item) => item.id)).toHaveLength(8)
    expect(galleryDrawings(many, 'all', '').map((item) => item.id)).toHaveLength(10)
    expect(formatAgo(1_000, 1_000)).toBe('just now')
    expect(formatAgo(1_000, 1_000 + 2 * 60 * 60 * 1000)).toBe('2h ago')
    expect(formatAgo(1_000, 1_000 + 5 * 24 * 60 * 60 * 1000)).toBe('5d ago')
  })

  it('ships sample folders and diagrams for the first-run gallery', () => {
    const { folders, drawings } = buildSampleLibrary(1_700_000_000_000)
    expect(folders.map((folder) => folder.name)).toEqual([
      'Design',
      'Hiring',
      'Infrastructure',
      'Product',
      'Research',
    ])
    expect(drawings.map((item) => item.name)).toEqual([
      'Data model',
      'Order states',
      'Settings wireframe',
      'Pricing page',
      'Launch checklist',
      'Interview notes',
      'Hiring loop',
      'Kitchen layout',
    ])
    expect(drawings.filter((item) => item.starred).map((item) => item.name)).toEqual([
      'Data model',
      'Order states',
      'Settings wireframe',
    ])
    expect(drawings.find((item) => item.id === 'sample-data-model')?.searchText).toMatch(/Users/)
  })

  it('walks folder trees and sanitizes export names', () => {
    const folders = [
      { id: 'root', name: 'Root', parentId: null, createdAt: 1, updatedAt: 1, trashedAt: null },
      { id: 'child', name: 'Child', parentId: 'root', createdAt: 1, updatedAt: 1, trashedAt: null },
    ]
    expect(childFolders(folders, null).map((folder) => folder.id)).toEqual(['root'])
    expect(descendantFolderIds(folders, 'root')).toEqual(['root', 'child'])
    expect(sanitizeFileName('a/b:c')).toBe('a-b-c')
    expect(stripExtension('Map.excalidraw')).toBe('Map')
    expect(stripExtension('software-architecture.excalidrawlib')).toBe('software-architecture')
    expect(distinctFileNames(['Plan.excalidraw', 'plan.excalidraw'])).toEqual([
      'Plan.excalidraw',
      'plan (2).excalidraw',
    ])
    expect(drawingIdFromSearch('?id=abc')).toBe('abc')
    expect(drawingIdFromSearch('')).toBeNull()
  })

  it('lists live vs trashed folders', () => {
    const folders = [
      { id: 'live', name: 'Live', parentId: null, createdAt: 1, updatedAt: 1, trashedAt: null },
      { id: 'gone', name: 'Gone', parentId: null, createdAt: 1, updatedAt: 1, trashedAt: 9 },
    ]
    expect(visibleFolders(folders, 'all').map((folder) => folder.id)).toEqual(['live'])
    expect(visibleFolders(folders, 'trash').map((folder) => folder.id)).toEqual(['gone'])
  })

  it('fills drawing and folder defaults', () => {
    const drawing = createDrawingRecord({ name: '  Map  ' })
    expect(drawing.name).toBe('Map')
    expect(drawing.folderId).toBeNull()
    expect(drawing.data).toContain('"type":"excalidraw"')
    expect(createFolderRecord({ name: '  Docs  ' }).name).toBe('Docs')
  })

  it('builds panel and tab URLs for a drawing', () => {
    expect(drawPageUrl('abc')).toBe('draw.html?id=abc')
    expect(drawPageUrl('abc', { openLibrary: true })).toBe('draw.html?id=abc&openLibrary=1')
    expect(drawPageUrl(undefined, { openLibrary: true })).toBe('draw.html?openLibrary=1')
    expect(toolboxDrawUrl('abc')).toBe('index.html#/tools/design/draw?id=abc')
    expect(toolboxDrawUrl('abc', { openLibrary: true })).toBe(
      'index.html#/tools/design/draw?id=abc&openLibrary=1',
    )
    expect(toolboxDrawUrl()).toBe('index.html#/tools/design/draw')
    expect(withOpenLibraryQuery('draw.html?id=abc')).toBe('draw.html?id=abc&openLibrary=1')
    expect(openLibraryFromSearch('?id=abc&openLibrary=1')).toBe(true)
    expect(openLibraryFromSearch('?id=abc')).toBe(false)
  })

  it('uses an opaque canvas unless the website should show through', async () => {
    expect(pageDrawCanvasBackground(true, '#ffffff')).toBe('transparent')
    expect(pageDrawCanvasBackground(false, 'transparent')).toBe('#ffffff')
    expect(pageDrawCanvasBackground(false, '#abc123')).toBe('#abc123')
    expect(pageDrawCanvasBackground(false, undefined, true)).toBe('#121212')
    expect(pageDrawCanvasBackground(false, '#ffffff', false, true)).toBe('transparent')
    expect(pageDrawShowsDottedCanvas(true)).toBe(true)
    expect(pageDrawShowsDottedCanvas(true, { gridModeEnabled: true })).toBe(false)
    expect(pageDrawShowsDottedCanvas(true, { gridModeEnabled: false })).toBe(true)
    expect(pageDrawShowsDottedCanvas(true, { seeThroughOverlay: true })).toBe(false)
    expect(pageDrawShowsDottedCanvas(false, { gridModeEnabled: false })).toBe(false)
    expect(pageDrawGridModeEnabled(true, false)).toBe(true)
    expect(pageDrawGridModeEnabled(true, true)).toBe(false)
    expect(pageDrawGridModeEnabled(false, false)).toBe(false)
    expect(dottedPaperFill('#5b57d1')).toBe('#5b57d1')
    expect(dottedPaperFill(null)).toBe('#f7f4ee')
    expect(dottedInkForPaper('#f7f4ee')).toBe('rgb(0 0 0 / 16%)')
    expect(dottedInkForPaper('#1a1916')).toBe('rgb(255 255 255 / 18%)')
    resetChromeMockStorage()
    expect(await readPageDrawSeeThrough()).toBe(false)
    await writePageDrawSeeThrough(true)
    expect(await readPageDrawSeeThrough()).toBe(true)
    expect(await readDrawDottedCanvas()).toBe(false)
    await writeDrawDottedCanvas(true)
    expect(await readDrawDottedCanvas()).toBe(true)
  })

  it('opens a drawing tab with the library panel instead of Draw home', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    await openDrawForLibrary()
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: 'draw.html?openLibrary=1',
      active: true,
    })
  })

  it('keys on-page drawings by origin and path', () => {
    expect(pageDrawKeyFromUrl('https://example.com/docs/intro?x=1#hash')).toBe(
      'https://example.com/docs/intro',
    )
    expect(pageDrawOverlayUrl('https://example.com/docs', 'Intro')).toBe(
      'page-draw.html?pageKey=https%3A%2F%2Fexample.com%2Fdocs&title=Intro',
    )
    expect(pageDrawOverlayUrl('https://example.com/docs', 'Intro', { recording: true })).toBe(
      'page-draw.html?pageKey=https%3A%2F%2Fexample.com%2Fdocs&title=Intro&recording=1&seeThrough=1',
    )
    expect(pageDrawOverlayUrl('https://example.com/docs', 'Intro', { seeThrough: true })).toBe(
      'page-draw.html?pageKey=https%3A%2F%2Fexample.com%2Fdocs&title=Intro&seeThrough=1',
    )
  })
})
