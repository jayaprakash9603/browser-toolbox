import { afterEach, describe, expect, it, vi } from 'vitest'

import DOMPurify from 'dompurify'

import { directoryOpen, fileOpen, fileSave, supported } from '@/shims/browser-fs-access'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mermaid sanitizer', () => {
  it('exposes DOMPurify.addHook so flowchart previews can render', () => {
    expect(typeof DOMPurify.addHook).toBe('function')
    expect(typeof DOMPurify.sanitize).toBe('function')
    expect(DOMPurify.sanitize('<b>ok</b>')).toContain('ok')
    DOMPurify.addHook('beforeSanitizeAttributes', () => undefined)
    DOMPurify.removeAllHooks()
  })
})

describe('draw file picker in the extension', () => {
  it('does not use the File System Access API', () => {
    expect(supported).toBe(false)
  })

  it('opens a file input so Load from file works on extension pages', async () => {
    const file = new File(['{"type":"excalidraw","elements":[]}'], 'map.excalidraw', {
      type: 'application/json',
    })
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      const element = create(tagName, options)
      if (tagName !== 'input') return element
      const input = element as HTMLInputElement
      input.click = () => {
        Object.defineProperty(input, 'files', {
          configurable: true,
          value: {
            0: file,
            length: 1,
            item: () => file,
            [Symbol.iterator]: function* () {
              yield file
            },
          },
        })
        input.dispatchEvent(new Event('change'))
      }
      return input
    })

    const opened = await fileOpen({ extensions: ['.excalidraw'], mimeTypes: ['application/json'] })
    expect(opened).toBe(file)
  })

  it('downloads a blob instead of calling showSaveFilePicker', async () => {
    const create = document.createElement.bind(document)
    const clicks: string[] = []
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      const element = create(tagName, options)
      if (tagName !== 'a') return element
      const anchor = element as HTMLAnchorElement
      anchor.click = () => {
        clicks.push(anchor.download)
        anchor.dispatchEvent(new Event('click'))
      }
      return anchor
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:draw')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

    await fileSave(new Blob(['scene'], { type: 'application/json' }), { fileName: 'board.excalidraw' })
    expect(clicks).toEqual(['board.excalidraw'])
  })

  it('can pick a folder through a directory file input', async () => {
    const nested = new File(['x'], 'icon.svg', { type: 'image/svg+xml' })
    Object.defineProperty(nested, 'webkitRelativePath', { value: 'icons/icon.svg' })
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      const element = create(tagName, options)
      if (tagName !== 'input') return element
      const input = element as HTMLInputElement
      input.click = () => {
        Object.defineProperty(input, 'files', {
          configurable: true,
          value: {
            0: nested,
            length: 1,
            item: () => nested,
            [Symbol.iterator]: function* () {
              yield nested
            },
          },
        })
        input.dispatchEvent(new Event('change'))
      }
      return input
    })

    const files = await directoryOpen({ recursive: true })
    expect(files).toEqual([nested])
  })
})
