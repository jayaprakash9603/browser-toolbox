import { STORAGE_KEYS } from '@/core/constants'
import type { ScrapeHistoryEntry, ScrapeTemplate, ScraperViewMode } from '@/core/scraper'

const HISTORY_LIMIT = 40
const HISTORY_ROW_CAP = 1500

export interface ScraperPrefs {
  viewMode: ScraperViewMode
  workspaceTab: 'scraper' | 'templates' | 'history'
  includeHiddenOnExport: boolean
}

const DEFAULT_PREFS: ScraperPrefs = {
  viewMode: 'table',
  workspaceTab: 'scraper',
  includeHiddenOnExport: false,
}

function id(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export async function loadTemplates(): Promise<ScrapeTemplate[]> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.dataScraperTemplates)
  const list = data[STORAGE_KEYS.dataScraperTemplates]
  return Array.isArray(list) ? (list as ScrapeTemplate[]) : []
}

export async function saveTemplates(templates: ScrapeTemplate[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperTemplates]: templates })
}

export async function upsertTemplate(input: Omit<ScrapeTemplate, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<ScrapeTemplate> {
  const list = await loadTemplates()
  const now = Date.now()
  const existing = input.id ? list.find((t) => t.id === input.id) : undefined
  const next: ScrapeTemplate = {
    ...input,
    id: existing?.id ?? input.id ?? id(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  const templates = existing ? list.map((t) => (t.id === next.id ? next : t)) : [next, ...list]
  await saveTemplates(templates)
  return next
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const list = await loadTemplates()
  await saveTemplates(list.filter((t) => t.id !== templateId))
}

export async function duplicateTemplate(templateId: string): Promise<ScrapeTemplate | null> {
  const list = await loadTemplates()
  const source = list.find((t) => t.id === templateId)
  if (!source) return null
  return upsertTemplate({
    ...source,
    id: undefined,
    name: `${source.name} copy`,
  })
}

export async function exportTemplatesJson(templates: ScrapeTemplate[]): Promise<string> {
  return JSON.stringify({ version: 1, templates }, null, 2)
}

export function parseImportedTemplates(raw: string): ScrapeTemplate[] {
  const parsed = JSON.parse(raw) as { templates?: ScrapeTemplate[] } | ScrapeTemplate[]
  const list = Array.isArray(parsed) ? parsed : parsed.templates
  if (!Array.isArray(list)) throw new Error('No templates in file')
  return list.filter((t) => t && typeof t.name === 'string' && typeof t.rowSelector === 'string')
}

export async function loadHistory(): Promise<ScrapeHistoryEntry[]> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.dataScraperHistory)
  const list = data[STORAGE_KEYS.dataScraperHistory]
  return Array.isArray(list) ? (list as ScrapeHistoryEntry[]) : []
}

export async function saveHistoryEntry(entry: Omit<ScrapeHistoryEntry, 'id'>): Promise<ScrapeHistoryEntry> {
  const list = await loadHistory()
  const rows = entry.rows
  const truncated = Boolean(rows && rows.length > HISTORY_ROW_CAP)
  const next: ScrapeHistoryEntry = {
    ...entry,
    id: id(),
    rows: rows?.slice(0, HISTORY_ROW_CAP),
    truncated,
  }
  const history = [next, ...list].slice(0, HISTORY_LIMIT)
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperHistory]: history })
  } catch {
    const slim = [{ ...next, rows: next.rows?.slice(0, 200) }, ...list.map((h) => ({ ...h, rows: undefined }))].slice(
      0,
      HISTORY_LIMIT,
    )
    await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperHistory]: slim })
  }
  return next
}

export async function deleteHistoryEntry(idValue: string): Promise<void> {
  const list = await loadHistory()
  await chrome.storage.local.set({
    [STORAGE_KEYS.dataScraperHistory]: list.filter((h) => h.id !== idValue),
  })
}

export async function clearHistory(): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperHistory]: [] })
}

export async function loadPrefs(): Promise<ScraperPrefs> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.dataScraperPrefs)
  const prefs = data[STORAGE_KEYS.dataScraperPrefs] as Partial<ScraperPrefs> | undefined
  return { ...DEFAULT_PREFS, ...prefs }
}

export async function savePrefs(patch: Partial<ScraperPrefs>): Promise<ScraperPrefs> {
  const current = await loadPrefs()
  const next = { ...current, ...patch }
  await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperPrefs]: next })
  return next
}
