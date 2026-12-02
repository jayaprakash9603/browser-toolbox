import { WEB_NOTES_INDEX_KEY, WEB_NOTES_SETTINGS_KEY, WEB_NOTES_UNDO_MS, pageStorageKey } from './constants'
import { purgeExpiredDeletes } from './comments'
import { createPageRecord, parsePageUrl } from './url'
import { normalizeWebNoteSettings } from './settings'
import type {
  UrlMatchingMode,
  WebNoteComment,
  WebNoteIndex,
  WebNotePage,
  WebNotePageRecord,
  WebNoteSettings,
} from './types'

let queue: Promise<unknown> = Promise.resolve()

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run)
  queue = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

async function readJson<T>(key: string): Promise<T | undefined> {
  try {
    const stored = await chrome.storage.local.get(key)
    return stored[key] as T | undefined
  } catch {
    return undefined
  }
}

export async function loadWebNoteSettings(): Promise<WebNoteSettings> {
  return normalizeWebNoteSettings(await readJson(WEB_NOTES_SETTINGS_KEY))
}

export function updateWebNoteSettings(
  mutate: (current: WebNoteSettings) => WebNoteSettings,
): Promise<WebNoteSettings> {
  return enqueue(async () => {
    const current = await loadWebNoteSettings()
    const next = mutate(current)
    if (next !== current) {
      try {
        await chrome.storage.local.set({ [WEB_NOTES_SETTINGS_KEY]: next })
      } catch (error) {
        if (isQuotaError(error)) throw error
        throw error
      }
    }
    return next
  })
}

export async function loadWebNoteIndex(): Promise<WebNoteIndex> {
  const stored = await readJson<WebNoteIndex>(WEB_NOTES_INDEX_KEY)
  return { pages: stored?.pages && typeof stored.pages === 'object' ? stored.pages : {} }
}

async function writeIndex(index: WebNoteIndex): Promise<void> {
  await chrome.storage.local.set({ [WEB_NOTES_INDEX_KEY]: index })
}

export async function loadPageRecord(pageId: string): Promise<WebNotePageRecord | null> {
  const stored = await readJson<WebNotePageRecord>(pageStorageKey(pageId))
  if (!stored?.page || !Array.isArray(stored.comments)) return null
  return {
    page: stored.page,
    comments: purgeExpiredDeletes(stored.comments, Date.now(), WEB_NOTES_UNDO_MS),
  }
}

export function savePageRecord(record: WebNotePageRecord): Promise<WebNotePageRecord> {
  return enqueue(async () => {
    const comments = purgeExpiredDeletes(record.comments)
    const next = { page: { ...record.page, updatedAt: Date.now() }, comments }
    const index = await loadWebNoteIndex()
    index.pages[next.page.id] = next.page
    await chrome.storage.local.set({ [pageStorageKey(next.page.id)]: next })
    await writeIndex(index)
    return next
  })
}

export async function upsertPageComments(
  page: WebNotePage,
  mutate: (comments: WebNoteComment[]) => WebNoteComment[],
): Promise<WebNotePageRecord> {
  return enqueue(async () => {
    const existing = await loadPageRecord(page.id)
    const comments = mutate(existing?.comments ?? [])
    const next: WebNotePageRecord = {
      page: { ...(existing?.page ?? page), title: page.title || existing?.page.title || page.hostname, updatedAt: Date.now() },
      comments,
    }
    const index = await loadWebNoteIndex()
    index.pages[next.page.id] = next.page
    await chrome.storage.local.set({ [pageStorageKey(next.page.id)]: next })
    await writeIndex(index)
    return next
  })
}

export async function clearPageComments(pageId: string): Promise<void> {
  await enqueue(async () => {
    const index = await loadWebNoteIndex()
    delete index.pages[pageId]
    await chrome.storage.local.remove(pageStorageKey(pageId))
    await writeIndex(index)
  })
}

export async function clearAllWebNotes(): Promise<void> {
  await enqueue(async () => {
    const index = await loadWebNoteIndex()
    const keys = Object.keys(index.pages).map(pageStorageKey)
    if (keys.length > 0) await chrome.storage.local.remove(keys)
    await writeIndex({ pages: {} })
  })
}

export async function loadAllPageRecords(): Promise<WebNotePageRecord[]> {
  const index = await loadWebNoteIndex()
  const ids = Object.keys(index.pages)
  const records: WebNotePageRecord[] = []
  for (const id of ids) {
    const record = await loadPageRecord(id)
    if (record) records.push(record)
  }
  return records
}

export async function estimateWebNotesUsage(): Promise<{ bytes: number; comments: number; pages: number }> {
  const records = await loadAllPageRecords()
  const comments = records.reduce((sum, record) => sum + record.comments.filter((item) => !item.isDeleted).length, 0)
  const encoded = new TextEncoder().encode(JSON.stringify(records)).length
  return { bytes: encoded, comments, pages: records.length }
}

export async function resolvePageContext(
  url: string,
  title: string,
  mode?: UrlMatchingMode,
): Promise<{ page: WebNotePage; domainPage: WebNotePage; settings: WebNoteSettings } | null> {
  const settings = await loadWebNoteSettings()
  const parsed = parsePageUrl(url)
  if (!parsed) return null
  const page = createPageRecord(url, title, mode ?? settings.urlMatchingMode)
  const domainPage = createPageRecord(url, title, 'domain', Date.now(), 'domain')
  if (!page || !domainPage) return null
  return { page, domainPage, settings }
}

export function isQuotaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /quota/i.test(message)
}

export function watchWebNotes(
  listener: (change: { settings?: WebNoteSettings; pageId?: string }) => void,
): () => void {
  const onChanged = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
    if (area !== 'local') return
    if (changes[WEB_NOTES_SETTINGS_KEY]) {
      listener({ settings: normalizeWebNoteSettings(changes[WEB_NOTES_SETTINGS_KEY].newValue) })
    }
    for (const key of Object.keys(changes)) {
      if (key.startsWith('toolbox.webNotes.page.')) {
        listener({ pageId: key.slice('toolbox.webNotes.page.'.length) })
      }
    }
  }
  chrome.storage.onChanged.addListener(onChanged)
  return () => chrome.storage.onChanged.removeListener(onChanged)
}
