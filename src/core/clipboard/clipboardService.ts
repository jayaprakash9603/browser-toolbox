import { DEFAULT_CLIPBOARD_HISTORY_LIMIT, MAX_CLIPBOARD_HISTORY_LIMIT, STORAGE_KEYS } from '@/core/constants'
import { eventBus } from '@/core/events'
import { requestPermissions } from '@/core/permissions/siteAccess'
import { get, remove, set } from '@/core/storage'
import { getSettings } from '@/features/settings/settingsService'

import {
  blobToDataUrl,
  dataUrlToBlob,
  extractImagesFromCopiedText,
  isClipboardImageMeta,
  loadClipboardImageBlob,
  prepareClipboardImage,
  sanitizeImageUrls,
  saveClipboardImageBlob,
  trimClipboardImages,
  type ClipboardImageMeta,
  type ClipboardImagePayload,
} from './clipboardImage'
import { MAX_CLIPBOARD_CAPTURE_CHARS } from './readCopySelection'

export interface ClipboardEntry {
  id: string
  text: string
  createdAt: number
  pinned: boolean
  charCount: number
  wordCount: number
  kind?: 'text' | 'image'
  image?: ClipboardImageMeta
  imageUrls?: string[]
}

export interface ClipboardCaptureInput {
  text?: string
  image?: ClipboardImagePayload
  imageUrls?: string[]
}

export function isImageClipboardEntry(entry: ClipboardEntry): boolean {
  return entry.kind === 'image' || Boolean(entry.image)
}

export function clipboardEntryHasImages(entry: ClipboardEntry): boolean {
  return isImageClipboardEntry(entry) || (entry.imageUrls?.length ?? 0) > 0
}

function makeEntry(
  text: string,
  extras: Pick<ClipboardEntry, 'kind' | 'image' | 'imageUrls'> = {},
  pinned = false,
): ClipboardEntry {
  const trimmed = text.trim()
  return {
    id: crypto.randomUUID(),
    text,
    createdAt: Date.now(),
    pinned,
    charCount: text.length,
    wordCount: trimmed ? trimmed.split(/\s+/).length : 0,
    ...extras,
  }
}

export async function getHistory(): Promise<ClipboardEntry[]> {
  const history = await get<unknown>(STORAGE_KEYS.clipboardHistory)
  if (!Array.isArray(history)) return []
  return history.filter(isClipboardEntry).map((entry) => {
    const imageUrls = entry.imageUrls ? sanitizeImageUrls(entry.imageUrls) : []
    return imageUrls.length ? { ...entry, imageUrls } : { ...entry, imageUrls: undefined }
  })
}

function isClipboardEntry(value: unknown): value is ClipboardEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  if (typeof entry.id !== 'string') return false
  if (typeof entry.text !== 'string') return false
  if (typeof entry.createdAt !== 'number' || !Number.isFinite(entry.createdAt)) return false
  if (typeof entry.pinned !== 'boolean') return false
  if (typeof entry.charCount !== 'number' || !Number.isFinite(entry.charCount)) return false
  if (typeof entry.wordCount !== 'number' || !Number.isFinite(entry.wordCount)) return false
  if (entry.kind !== undefined && entry.kind !== 'text' && entry.kind !== 'image') return false
  if (entry.image !== undefined && !isClipboardImageMeta(entry.image)) return false
  if (entry.imageUrls !== undefined && !Array.isArray(entry.imageUrls)) return false
  const imageUrls = entry.imageUrls === undefined ? [] : sanitizeImageUrls(entry.imageUrls)
  const hasImage = isClipboardImageMeta(entry.image)
  if (!entry.text.trim() && !hasImage && imageUrls.length === 0) return false
  return true
}

async function saveHistory(entries: ClipboardEntry[]) {
  const settings = await getSettings()
  const limit = Math.min(settings.clipboardHistoryLimit || DEFAULT_CLIPBOARD_HISTORY_LIMIT, MAX_CLIPBOARD_HISTORY_LIMIT)
  const pinned = entries.filter((e) => e.pinned)
  const unpinned = entries.filter((e) => !e.pinned).slice(0, limit)
  const next = [...unpinned, ...pinned]
  await set(STORAGE_KEYS.clipboardHistory, next)
  return next
}

function mergeExtractedImages(
  text: string,
  image: ClipboardImagePayload | undefined,
  imageUrls: string[] | undefined,
): { image?: ClipboardImagePayload; imageUrls: string[] } {
  const extracted = extractImagesFromCopiedText(text)
  const urls = sanitizeImageUrls([...(imageUrls ?? []), ...extracted.imageUrls])
  return { image: image ?? extracted.image, imageUrls: urls }
}

export async function addClipboardCapture(
  input: ClipboardCaptureInput,
): Promise<ClipboardEntry | undefined> {
  const text = (input.text ?? '').slice(0, MAX_CLIPBOARD_CAPTURE_CHARS)
  const merged = mergeExtractedImages(text, input.image, input.imageUrls)
  const prepared = merged.image ? await prepareClipboardImage(merged.image) : undefined
  const imageUrls = merged.imageUrls
  if (!text.trim() && !prepared && imageUrls.length === 0) return undefined

  const settings = await getSettings()
  if (!settings.clipboardHistoryEnabled) return undefined

  const history = await getHistory()
  if (prepared) {
    const existing = history.find((entry) => entry.image?.fingerprint === prepared.meta.fingerprint)
    if (existing) {
      const updated: ClipboardEntry = {
        ...existing,
        createdAt: Date.now(),
        text: text.trim() ? text : existing.text,
        image: prepared.meta,
        imageUrls: imageUrls.length ? imageUrls : existing.imageUrls,
      }
      const rest = history.filter((entry) => entry.id !== existing.id)
      await saveClipboardImageBlob(updated.id, prepared.dataUrl)
      await saveHistory([updated, ...rest])
      eventBus.emit('CLIPBOARD_UPDATED', { entryId: updated.id })
      return updated
    }
  } else if (text.trim()) {
    const existing = history.find((entry) => !entry.image && entry.text === text)
    if (existing) {
      const updated: ClipboardEntry = {
        ...existing,
        createdAt: Date.now(),
        imageUrls: imageUrls.length ? imageUrls : existing.imageUrls,
      }
      const rest = history.filter((entry) => entry.id !== existing.id)
      await saveHistory([updated, ...rest])
      eventBus.emit('CLIPBOARD_UPDATED', { entryId: updated.id })
      return updated
    }
  }

  const imageFirst = Boolean(prepared) && text.trim().length < 80
  const entry = makeEntry(text, {
    kind: imageFirst ? 'image' : undefined,
    image: prepared?.meta,
    imageUrls: imageUrls.length ? imageUrls : undefined,
  })
  if (prepared) await saveClipboardImageBlob(entry.id, prepared.dataUrl)
  const saved = await saveHistory([entry, ...history])
  void trimClipboardImages(saved.filter((item) => item.image).map((item) => item.id))
  eventBus.emit('CLIPBOARD_UPDATED', { entryId: entry.id })
  return entry
}

export async function addClipboardEntry(text: string): Promise<ClipboardEntry | undefined> {
  return addClipboardCapture({ text })
}

export async function pinEntry(id: string, pinned: boolean): Promise<void> {
  const history = await getHistory()
  await saveHistory(history.map((entry) => (entry.id === id ? { ...entry, pinned } : entry)))
}

export async function deleteEntry(id: string): Promise<void> {
  await saveHistory((await getHistory()).filter((entry) => entry.id !== id))
}

export async function restoreEntry(entry: ClipboardEntry): Promise<void> {
  if (!isClipboardEntry(entry)) return
  const rest = (await getHistory()).filter((item) => {
    if (item.id === entry.id) return false
    if (entry.image || item.image) return true
    return !(entry.text && item.text === entry.text)
  })
  await saveHistory([entry, ...rest].sort((a, b) => b.createdAt - a.createdAt))
  eventBus.emit('CLIPBOARD_UPDATED', { entryId: entry.id })
}

export async function clearHistory(includePinned = false): Promise<void> {
  if (includePinned) {
    await remove(STORAGE_KEYS.clipboardHistory)
    void trimClipboardImages([])
    return
  }
  const kept = await saveHistory((await getHistory()).filter((entry) => entry.pinned))
  void trimClipboardImages(kept.filter((entry) => entry.image).map((entry) => entry.id))
}

/** clipboardRead is optional; the prompt only appears when this runs from a click or key press. */
export function ensureClipboardReadPermission(): Promise<boolean> {
  return requestPermissions({ permissions: ['clipboardRead'] })
}

export async function readClipboardText(): Promise<string> {
  await ensureClipboardReadPermission()
  return navigator.clipboard.readText()
}

function writeClipboardTextSync(text: string): boolean {
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;'
    document.documentElement.appendChild(area)
    area.focus()
    area.select()
    area.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

export async function writeClipboardText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      /* fall back below */
    }
  }
  if (!writeClipboardTextSync(text)) {
    throw new Error('clipboard write failed')
  }
}

export async function getClipboardImageDataUrl(id: string): Promise<string | undefined> {
  const stored = await loadClipboardImageBlob(id)
  if (stored) return stored
  const entry = (await getHistory()).find((item) => item.id === id)
  return entry?.image?.thumbDataUrl
}

export async function writeClipboardImage(id: string): Promise<void> {
  const dataUrl = await getClipboardImageDataUrl(id)
  if (!dataUrl) throw new Error('clipboard image missing')
  const blob = await dataUrlToBlob(dataUrl)
  if (!blob) throw new Error('clipboard image missing')
  const mime = blob.type || 'image/png'
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('clipboard write failed')
  }
  await navigator.clipboard.write([new ClipboardItem({ [mime]: blob })])
}

function insertTextIntoPage(value: string): boolean {
  const active = document.activeElement
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    const start = active.selectionStart ?? active.value.length
    const end = active.selectionEnd ?? start
    active.setRangeText(value, start, end, 'end')
    active.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }
  if (active instanceof HTMLElement && active.isContentEditable) {
    return document.execCommand('insertText', false, value)
  }
  return false
}

export async function pasteClipboardEntry(text: string): Promise<'page' | 'clipboard'> {
  await writeClipboardText(text)
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript || !chrome.tabs?.query) {
    return 'clipboard'
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.id == null) return 'clipboard'
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: insertTextIntoPage,
      args: [text],
    })
    return result?.result ? 'page' : 'clipboard'
  } catch {
    return 'clipboard'
  }
}

async function readClipboardCaptureFromApi(): Promise<ClipboardCaptureInput | undefined> {
  await ensureClipboardReadPermission()
  const read = navigator.clipboard.read?.bind(navigator.clipboard)
  if (!read) {
    const text = await navigator.clipboard.readText()
    return text ? { text } : undefined
  }
  const items = await read()
  let text = ''
  let image: ClipboardImagePayload | undefined
  for (const item of items) {
    if (!text && item.types.includes('text/plain')) {
      text = await (await item.getType('text/plain')).text()
    }
    if (!text && item.types.includes('text/html')) {
      text = await (await item.getType('text/html')).text()
    }
    const imageType = item.types.find((type) => type.startsWith('image/'))
    if (imageType && !image) {
      const blob = await item.getType(imageType)
      image = { mime: blob.type || imageType, dataUrl: await blobToDataUrl(blob) }
    }
  }
  if (!text && !image) return undefined
  return { text, image }
}

export async function captureClipboard(): Promise<ClipboardEntry | undefined> {
  try {
    const input = await readClipboardCaptureFromApi()
    if (!input) return undefined
    return await addClipboardCapture(input)
  } catch {
    return undefined
  }
}
