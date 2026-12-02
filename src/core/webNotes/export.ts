import { DEFAULT_WEB_NOTES_SETTINGS } from './constants'
import { normalizeWebNoteSettings } from './settings'
import type { WebNoteComment, WebNoteExportPayload, WebNotePage, WebNotePageRecord, WebNoteSettings } from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function parseComment(value: unknown): WebNoteComment | null {
  if (!isRecord(value)) return null
  const id = asString(value.id)
  const pageId = asString(value.pageId)
  const type = asString(value.type)
  const content = asString(value.content)
  if (!id || !pageId || !content) return null
  if (type !== 'text' && type !== 'location' && type !== 'general') return null
  const author = isRecord(value.author)
    ? {
        id: asString(value.author.id) ?? 'local',
        name: asString(value.author.name) ?? 'You',
        initials: asString(value.author.initials) ?? 'Y',
      }
    : { id: 'local', name: 'You', initials: 'Y' }
  return {
    id,
    pageId,
    type,
    content,
    selectedText: asString(value.selectedText),
    author,
    createdAt: asNumber(value.createdAt) ?? Date.now(),
    updatedAt: asNumber(value.updatedAt) ?? Date.now(),
    status: value.status === 'resolved' ? 'resolved' : 'open',
    isPinned: asBoolean(value.isPinned) ?? false,
    tags: Array.isArray(value.tags) ? value.tags.map(String) : [],
    replies: Array.isArray(value.replies)
      ? value.replies.flatMap((reply) => {
          if (!isRecord(reply) || !asString(reply.id) || !asString(reply.content)) return []
          return [
            {
              id: String(reply.id),
              content: String(reply.content),
              author: isRecord(reply.author)
                ? {
                    id: asString(reply.author.id) ?? 'local',
                    name: asString(reply.author.name) ?? 'You',
                    initials: asString(reply.author.initials) ?? 'Y',
                  }
                : author,
              createdAt: asNumber(reply.createdAt) ?? Date.now(),
              updatedAt: asNumber(reply.updatedAt) ?? Date.now(),
            },
          ]
        })
      : [],
    isDeleted: asBoolean(value.isDeleted) ?? false,
    deletedAt: asNumber(value.deletedAt),
    needsReattach: asBoolean(value.needsReattach) ?? false,
    color: asString(value.color),
    version: asNumber(value.version) ?? 1,
    anchor: isRecord(value.anchor)
      ? {
          type: value.anchor.type === 'location' ? 'location' : 'text',
          exactText: asString(value.anchor.exactText),
          prefix: asString(value.anchor.prefix),
          suffix: asString(value.anchor.suffix),
          startOffset: asNumber(value.anchor.startOffset),
          endOffset: asNumber(value.anchor.endOffset),
          selector: asString(value.anchor.selector),
          xpath: asString(value.anchor.xpath),
          elementTag: asString(value.anchor.elementTag),
          documentX: asNumber(value.anchor.documentX),
          documentY: asNumber(value.anchor.documentY),
          pageFingerprint: asString(value.anchor.pageFingerprint),
          confidence: asNumber(value.anchor.confidence),
        }
      : undefined,
  }
}

function parsePage(value: unknown): WebNotePage | null {
  if (!isRecord(value)) return null
  const id = asString(value.id)
  const originalUrl = asString(value.originalUrl)
  const hostname = asString(value.hostname)
  if (!id || !originalUrl || !hostname) return null
  return {
    id,
    normalizedUrl: asString(value.normalizedUrl) ?? originalUrl,
    originalUrl,
    origin: asString(value.origin) ?? '',
    hostname,
    pathname: asString(value.pathname) ?? '/',
    title: asString(value.title) ?? hostname,
    fingerprint: asString(value.fingerprint),
    createdAt: asNumber(value.createdAt) ?? Date.now(),
    updatedAt: asNumber(value.updatedAt) ?? Date.now(),
    scope: value.scope === 'domain' ? 'domain' : 'page',
  }
}

export function parseExportPayload(raw: unknown): WebNoteExportPayload | null {
  const value = typeof raw === 'string' ? safeJson(raw) : raw
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.pages)) return null
  const pages: WebNotePageRecord[] = []
  for (const entry of value.pages) {
    if (!isRecord(entry)) continue
    const page = parsePage(entry.page)
    if (!page) continue
    const comments = Array.isArray(entry.comments)
      ? entry.comments.map(parseComment).filter((item): item is WebNoteComment => item !== null)
      : []
    pages.push({ page, comments })
  }
  return {
    version: 1,
    exportedAt: asNumber(value.exportedAt) ?? Date.now(),
    settings: isRecord(value.settings) ? normalizeWebNoteSettings(value.settings) : undefined,
    pages,
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function buildExportPayload(
  pages: WebNotePageRecord[],
  settings?: WebNoteSettings,
  now = Date.now(),
): WebNoteExportPayload {
  return {
    version: 1,
    exportedAt: now,
    settings: settings ?? DEFAULT_WEB_NOTES_SETTINGS,
    pages,
  }
}

export function commentsToCsv(records: WebNotePageRecord[]): string {
  const rows = [['pageTitle', 'url', 'type', 'status', 'pinned', 'tags', 'quote', 'content', 'createdAt']]
  for (const record of records) {
    for (const comment of record.comments) {
      if (comment.isDeleted) continue
      rows.push([
        csvCell(record.page.title),
        csvCell(record.page.originalUrl),
        csvCell(comment.type),
        csvCell(comment.status),
        csvCell(comment.isPinned ? 'yes' : 'no'),
        csvCell(comment.tags.join('|')),
        csvCell(comment.selectedText ?? ''),
        csvCell(comment.content),
        csvCell(new Date(comment.createdAt).toISOString()),
      ])
    }
  }
  return rows.map((row) => row.join(',')).join('\n')
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
  return value
}
