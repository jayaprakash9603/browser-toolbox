const DB_NAME = 'toolbox-clipboard-images'
const STORE = 'images'
const MAX_IMAGE_URLS = 8
const MAX_URL_LENGTH = 2_000
const MAX_DATA_URL_CHARS = 1_200_000
const MAX_EDGE = 1_600
const THUMB_EDGE = 280
const MAX_PIXELS = 12_000_000

export interface ClipboardImageMeta {
  mime: string
  width: number
  height: number
  byteSize: number
  fingerprint: string
  thumbDataUrl: string
}

export interface ClipboardImagePayload {
  mime?: string
  dataUrl: string
}

export interface PreparedClipboardImage {
  meta: ClipboardImageMeta
  dataUrl: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function fingerprintDataUrl(dataUrl: string): string {
  let hash = 2166136261
  const sample = dataUrl.length > 8_000 ? dataUrl.slice(0, 4_000) + dataUrl.slice(-4_000) : dataUrl
  for (let i = 0; i < sample.length; i++) {
    hash ^= sample.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `${hash >>> 0}:${dataUrl.length}`
}

export function isSafeImageUrl(value: string): boolean {
  const url = value.trim()
  if (!url || url.length > MAX_URL_LENGTH) return false
  if (url.startsWith('data:image/') && url.length <= MAX_DATA_URL_CHARS) return true
  if (url.startsWith('blob:')) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function sanitizeImageUrls(urls: unknown, limit = MAX_IMAGE_URLS): string[] {
  if (!Array.isArray(urls)) return []
  const seen = new Set<string>()
  const next: string[] = []
  for (const item of urls) {
    if (typeof item !== 'string') continue
    const url = item.trim()
    if (!isSafeImageUrl(url) || seen.has(url)) continue
    seen.add(url)
    next.push(url)
    if (next.length >= limit) break
  }
  return next
}

const IMG_SRC = /<img\b[^>]*?\bsrc\s*=\s*(["'])([^"']+)\1/gi
const IMG_SRC_UNQUOTED = /<img\b[^>]*?\bsrc\s*=\s*([^\s>]+)/gi

export function extractImagesFromCopiedText(
  text: string,
  baseUrl?: string,
): { image?: ClipboardImagePayload; imageUrls: string[] } {
  if (!text || (!/<img\b/i.test(text) && !text.includes('data:image/'))) {
    return { imageUrls: [] }
  }
  const found: string[] = []
  const push = (raw: string) => {
    const src = raw.trim().replace(/^["']|["']$/g, '')
    if (!src) return
    if (src.startsWith('data:image/')) {
      found.push(src)
      return
    }
    try {
      found.push(baseUrl ? new URL(src, baseUrl).href : new URL(src).href)
    } catch {
      /* relative without a page URL cannot be resolved in the service worker */
    }
  }
  let match: RegExpExecArray | null
  IMG_SRC.lastIndex = 0
  while ((match = IMG_SRC.exec(text))) push(match[2] ?? '')
  if (found.length === 0) {
    IMG_SRC_UNQUOTED.lastIndex = 0
    while ((match = IMG_SRC_UNQUOTED.exec(text))) push(match[1] ?? '')
  }
  let image: ClipboardImagePayload | undefined
  const imageUrls: string[] = []
  for (const src of found) {
    if (src.startsWith('data:image/') && src.length <= MAX_DATA_URL_CHARS && !image) {
      const mime = src.slice(5, src.indexOf(';')) || 'image/png'
      image = { mime, dataUrl: src }
      continue
    }
    if (!src.startsWith('data:') && isSafeImageUrl(src) && !imageUrls.includes(src)) {
      imageUrls.push(src)
      if (imageUrls.length >= MAX_IMAGE_URLS) break
    }
  }
  return { image, imageUrls }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const response = await fetch(dataUrl)
    return await response.blob()
  } catch {
    const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl)
    if (!match) return null
    const mime = match[1] || 'image/png'
    try {
      const binary = match[2] ? atob(match[3] ?? '') : decodeURIComponent(match[3] ?? '')
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      return new Blob([bytes], { type: mime })
    } catch {
      return null
    }
  }
}

function outputMime(inputMime: string, preferJpeg: boolean): string {
  if (preferJpeg) return 'image/jpeg'
  if (inputMime === 'image/jpeg' || inputMime === 'image/webp') return inputMime
  return 'image/png'
}

async function canvasDataUrl(
  bitmap: ImageBitmap,
  maxEdge: number,
  mime: string,
  quality: number,
): Promise<string> {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  if (typeof OffscreenCanvas === 'function') {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob = await canvas.convertToBlob({ type: mime, quality })
    return blobToDataUrl(blob)
  }
  if (typeof document === 'undefined') return ''
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.drawImage(bitmap, 0, 0, width, height)
  return canvas.toDataURL(mime, quality)
}

function fallbackPrepared(dataUrl: string, mime: string, byteSize: number): PreparedClipboardImage {
  return {
    dataUrl,
    meta: {
      mime,
      width: 0,
      height: 0,
      byteSize,
      fingerprint: fingerprintDataUrl(dataUrl),
      thumbDataUrl: dataUrl,
    },
  }
}

export async function prepareClipboardImage(
  payload: ClipboardImagePayload,
): Promise<PreparedClipboardImage | undefined> {
  const raw = payload.dataUrl?.trim() ?? ''
  if (!raw.startsWith('data:image/') || raw.length > MAX_DATA_URL_CHARS) return undefined
  const mime = (payload.mime || raw.slice(5, raw.indexOf(';')) || 'image/png').toLowerCase()
  const blob = await dataUrlToBlob(raw)
  if (!blob || blob.size < 32) return undefined

  if (typeof createImageBitmap !== 'function') {
    return fallbackPrepared(raw, mime, blob.size)
  }

  try {
    const bitmap = await createImageBitmap(blob)
    if (bitmap.width * bitmap.height > MAX_PIXELS) {
      bitmap.close()
      return undefined
    }
    let fullMime = outputMime(mime, false)
    let dataUrl = await canvasDataUrl(bitmap, MAX_EDGE, fullMime, 0.88)
    if (!dataUrl || dataUrl.length > MAX_DATA_URL_CHARS) {
      fullMime = 'image/jpeg'
      dataUrl = await canvasDataUrl(bitmap, Math.min(MAX_EDGE, 1280), fullMime, 0.82)
    }
    const thumbDataUrl =
      (await canvasDataUrl(bitmap, THUMB_EDGE, 'image/jpeg', 0.72)) || dataUrl.slice(0, 80_000)
    const width = bitmap.width
    const height = bitmap.height
    bitmap.close()
    if (!dataUrl) return fallbackPrepared(raw, mime, blob.size)
    const sized = await dataUrlToBlob(dataUrl)
    return {
      dataUrl,
      meta: {
        mime: fullMime,
        width,
        height,
        byteSize: sized?.size ?? blob.size,
        fingerprint: fingerprintDataUrl(dataUrl),
        thumbDataUrl,
      },
    }
  } catch {
    return fallbackPrepared(raw, mime, blob.size)
  }
}

export function isClipboardImageMeta(value: unknown): value is ClipboardImageMeta {
  if (typeof value !== 'object' || value === null) return false
  const image = value as Record<string, unknown>
  return (
    typeof image.mime === 'string' &&
    typeof image.thumbDataUrl === 'string' &&
    image.thumbDataUrl.startsWith('data:image/') &&
    typeof image.width === 'number' &&
    Number.isFinite(image.width) &&
    typeof image.height === 'number' &&
    Number.isFinite(image.height) &&
    typeof image.byteSize === 'number' &&
    Number.isFinite(image.byteSize) &&
    typeof image.fingerprint === 'string'
  )
}

export async function saveClipboardImageBlob(id: string, dataUrl: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(dataUrl, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    /* quota / private mode */
  }
}

export async function loadClipboardImageBlob(id: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return null
  try {
    const db = await openDb()
    const value = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(id)
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return value
  } catch {
    return null
  }
}

export async function deleteClipboardImageBlob(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    /* ignore */
  }
}

export async function trimClipboardImages(keepIds: Iterable<string>): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const keep = new Set(keepIds)
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const req = store.openCursor()
      req.onsuccess = () => {
        const cursor = req.result
        if (!cursor) return
        if (!keep.has(String(cursor.key))) cursor.delete()
        cursor.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    /* ignore */
  }
}
