import { describe, expect, it } from 'vitest'

import {
  formatLibraryAddedToast,
  isAllowedLibraryUrl,
  isExtensionLibraryInstallHref,
  isLibraryDocument,
  libraryUrlFromAddHref,
  mergeDrawLibraryItems,
  parseLibraryJson,
  referrerIsOurExtension,
  takeAddLibraryUrlFromLocation,
} from '@/core/draw/library'
import { inspectDrawFile } from '@/tools/design/draw/importFile'

const V1_LIBRARY = JSON.stringify({
  type: 'excalidrawlib',
  version: 1,
  library: [
    [
      {
        type: 'line',
        id: 'hexagon',
        versionNonce: 1,
        x: 0,
        y: 0,
        strokeColor: '#881fa3',
      },
    ],
    [
      {
        type: 'ellipse',
        id: 'database',
        versionNonce: 2,
        x: 10,
        y: 10,
        strokeColor: '#228be6',
      },
    ],
  ],
})

describe('draw library files', () => {
  it('parses Excalidraw v1 .excalidrawlib files like Software Architecture', () => {
    const items = parseLibraryJson(V1_LIBRARY)
    expect(items).toHaveLength(2)
    expect(items[0]?.elements).toHaveLength(1)
    expect((items[0]?.elements[0] as { id: string }).id).toBe('hexagon')
    expect(items[1]?.status).toBe('published')
    expect(isLibraryDocument(JSON.parse(V1_LIBRARY))).toBe(true)
    expect(isLibraryDocument({ type: 'excalidraw', elements: [] })).toBe(false)
  })

  it('parses v2 libraryItems and merges by shape, not generated ids', () => {
    const first = parseLibraryJson(V1_LIBRARY)
    const again = parseLibraryJson(V1_LIBRARY)
    expect(first[0]?.id).not.toBe(again[0]?.id)
    const merged = mergeDrawLibraryItems(first, [
      ...again,
      {
        id: 'cache',
        status: 'published',
        created: 3,
        elements: [{ id: 'el-3', type: 'rectangle', versionNonce: 3 }],
      },
    ])
    expect(merged).toHaveLength(3)
  })

  it('treats .excalidrawlib imports as library items, not drawings', async () => {
    const file = new File([V1_LIBRARY], 'software-architecture.excalidrawlib', {
      type: 'application/json',
    })
    const imported = await inspectDrawFile(file)
    expect(imported.kind).toBe('library')
    if (imported.kind !== 'library') return
    expect(imported.items).toHaveLength(2)
  })
})

describe('Add to Excalidraw return URLs', () => {
  it('reads the library URL Chrome would block on chrome-extension://', () => {
    const href =
      'chrome-extension://hmffpknbcdjdpjcmemibifelkhpimnnbh/index.html#addLibrary=https%3A%2F%2Flibraries.excalidraw.com%2Flibraries%2Fsoftware-architecture.excalidrawlib&token=abc'
    expect(libraryUrlFromAddHref(href)).toBe(
      'https://libraries.excalidraw.com/libraries/software-architecture.excalidrawlib',
    )
    expect(isExtensionLibraryInstallHref(href, 'hmffpknbcdjdpjcmemibifelkhpimnnbh')).toBe(true)
    expect(isExtensionLibraryInstallHref(href, 'other-id')).toBe(false)
    expect(
      referrerIsOurExtension(
        'chrome-extension://hmffpknbcdjdpjcmemibifelkhpimnnbh/index.html',
        'hmffpknbcdjdpjcmemibifelkhpimnnbh',
      ),
    ).toBe(true)
  })

  it('allows official Excalidraw library hosts', () => {
    expect(isAllowedLibraryUrl('https://libraries.excalidraw.com/libraries/software-architecture.excalidrawlib')).toBe(
      true,
    )
    expect(
      isAllowedLibraryUrl(
        'https://raw.githubusercontent.com/excalidraw/excalidraw-libraries/main/libraries/foo.excalidrawlib',
      ),
    ).toBe(true)
    expect(isAllowedLibraryUrl('https://evil.example/payload.excalidrawlib')).toBe(false)
    expect(isAllowedLibraryUrl('http://libraries.excalidraw.com/libraries/foo.excalidrawlib')).toBe(false)
  })

  it('formats the added-to-Draw toast with the item count', () => {
    expect(
      formatLibraryAddedToast(1, {
        one: 'Added 1 item to Draw. Open the library panel to use this shape.',
        other: 'Added {count} items to Draw. Open the library panel to use these shapes.',
      }),
    ).toBe('Added 1 item to Draw. Open the library panel to use this shape.')
    expect(
      formatLibraryAddedToast(24, {
        one: 'Added 1 item to Draw. Open the library panel to use this shape.',
        other: 'Added {count} items to Draw. Open the library panel to use these shapes.',
      }),
    ).toBe('Added 24 items to Draw. Open the library panel to use these shapes.')
  })

  it('strips addLibrary from the Draw page hash after install', () => {
    const replaced: string[] = []
    const url = takeAddLibraryUrlFromLocation(
      {
        hash: '#addLibrary=https%3A%2F%2Flibraries.excalidraw.com%2Flibraries%2Ffoo.excalidrawlib&token=1',
        search: '?id=drawing-1',
        pathname: '/draw.html',
      },
      (next) => replaced.push(next),
    )
    expect(url).toBe('https://libraries.excalidraw.com/libraries/foo.excalidrawlib')
    expect(replaced).toEqual(['/draw.html?id=drawing-1'])
  })
})
