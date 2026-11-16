/**
 * Chrome extension pages advertise `showOpenFilePicker` but reject it.
 * Always use a file input / download link so Excalidraw can load and save.
 */

export const supported = false

type OpenOptions = {
  mimeTypes?: string[]
  extensions?: string[]
  multiple?: boolean
  description?: string
  legacySetup?: (
    resolve: (value: File | File[]) => void,
    rejectionHandler: () => void,
    input: HTMLInputElement,
  ) => ((reject?: (reason?: unknown) => void) => void) | void
}

type SaveOptions = {
  fileName?: string
  mimeTypes?: string[]
  extensions?: string[]
  description?: string
  legacySetup?: (
    resolve: (value: Blob) => void,
    rejectionHandler: () => void,
    anchor: HTMLAnchorElement,
  ) => ((reject?: (reason?: unknown) => void) => void) | void
}

function asList<T>(value: T | T[] | undefined): T[] {
  if (value == null) return [{} as T]
  return Array.isArray(value) ? value : [value]
}

export async function fileOpen(options: OpenOptions | OpenOptions[] = {}): Promise<File | File[]> {
  const list = asList(options)
  const first = list[0] ?? {}
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = Boolean(first.multiple)
    input.accept = [...list.flatMap((entry) => entry.mimeTypes ?? []), ...list.flatMap((entry) => entry.extensions ?? [])].join()
    const done = (value: File | File[]) => {
      cleanup?.()
      resolve(value)
    }
    const cleanup = first.legacySetup?.(done, () => cleanup?.(reject), input)
    input.addEventListener('change', () => {
      const files = input.files
      if (!files?.length) return
      done(input.multiple ? [...files] : files[0]!)
    })
    input.click()
  })
}

export async function fileSave(
  blobOrPromise: Blob | Promise<Blob> | Response,
  options: SaveOptions | SaveOptions[] = {},
): Promise<null> {
  const first = asList(options)[0] ?? {}
  const blob =
    blobOrPromise instanceof Response
      ? await blobOrPromise.blob()
      : await blobOrPromise
  const anchor = document.createElement('a')
  anchor.download = first.fileName || 'Untitled'
  anchor.rel = 'noopener'
  anchor.href = URL.createObjectURL(blob)
  const done = () => {
    cleanup?.()
    window.setTimeout(() => URL.revokeObjectURL(anchor.href), 30_000)
  }
  const cleanup = first.legacySetup?.(done, () => cleanup?.(), anchor)
  anchor.addEventListener('click', done)
  anchor.click()
  return null
}

export async function directoryOpen(options: {
  recursive?: boolean
  skipDirectory?: (entry: { name: string; kind: 'directory' }) => boolean
  legacySetup?: OpenOptions['legacySetup']
} = {}): Promise<File[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.setAttribute('webkitdirectory', 'true')
    const done = (value: File | File[]) => {
      cleanup?.()
      resolve(Array.isArray(value) ? value : [value])
    }
    const cleanup = options.legacySetup?.(done, () => cleanup?.(reject), input)
    input.addEventListener('change', () => {
      let files = [...(input.files ?? [])]
      if (options.recursive) {
        if (options.skipDirectory) {
          files = files.filter((file) =>
            file.webkitRelativePath.split('/').every((part) => !options.skipDirectory?.({ name: part, kind: 'directory' })),
          )
        }
      } else {
        files = files.filter((file) => file.webkitRelativePath.split('/').length === 2)
      }
      done(files)
    })
    input.click()
  })
}
