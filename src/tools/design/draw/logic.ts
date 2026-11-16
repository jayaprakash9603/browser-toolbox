import { extractSceneText, sceneText } from '@excaliself/features/drawings/search'

import type { DrawDrawing, DrawFile, DrawFolder } from '@/core/draw'

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
export const MAX_DRAWING_IMAGE_BYTES = 20 * 1024 * 1024

export type DrawView = 'home' | 'all' | 'starred' | 'trash' | string

export const HOME_RECENT_LIMIT = 8

export interface BinaryFileLike {
  mimeType?: string
  dataURL?: string
}

export interface SceneContent {
  type?: string
  version?: number
  source?: string
  elements: readonly Record<string, unknown>[]
  appState?: Record<string, unknown>
  files?: Record<string, BinaryFileLike | undefined>
}

export interface PreparedScene {
  data: string
  searchText: string
  files: Omit<DrawFile, 'drawingId'>[]
  skippedImages: number
}

export function parseSceneContent(value: unknown): SceneContent | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.elements)) return null
  return {
    type: typeof record.type === 'string' ? record.type : undefined,
    version: typeof record.version === 'number' ? record.version : undefined,
    source: typeof record.source === 'string' ? record.source : undefined,
    elements: record.elements as Record<string, unknown>[],
    appState:
      record.appState && typeof record.appState === 'object'
        ? (record.appState as Record<string, unknown>)
        : {},
    files:
      record.files && typeof record.files === 'object'
        ? (record.files as SceneContent['files'])
        : {},
  }
}

export function parseSceneJson(text: string): SceneContent {
  const parsed = parseSceneContent(JSON.parse(text) as unknown)
  if (!parsed) throw new Error('Not an Excalidraw scene')
  return parsed
}

export function hashString(value: string): string {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

export function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

export function referencedFileIds(
  elements: readonly Record<string, unknown>[],
  keepDeletedSince = Number.POSITIVE_INFINITY,
): Set<string> {
  return new Set(
    elements.flatMap((element) =>
      element.type === 'image' &&
      typeof element.fileId === 'string' &&
      (!element.isDeleted ||
        (typeof element.updated === 'number' && element.updated > keepDeletedSince))
        ? [element.fileId]
        : [],
    ),
  )
}

export function toPersistedFiles(
  elements: readonly Record<string, unknown>[],
  files: Record<string, BinaryFileLike | undefined>,
): Omit<DrawFile, 'drawingId'>[] {
  const referenced = referencedFileIds(elements)
  return Object.entries(files)
    .filter(([fileId, file]) => referenced.has(fileId) && Boolean(file?.dataURL))
    .map(([fileId, file]) => ({
      fileId,
      mimeType: file?.mimeType || 'image/png',
      dataUrl: file?.dataURL || '',
      createdAt: Date.now(),
    }))
}

export function selectOversizedImages(
  elements: readonly Record<string, unknown>[],
  files: Record<string, BinaryFileLike | undefined>,
  stored: ReadonlySet<string>,
): string[] {
  return elements.flatMap((element) => {
    if (element.type !== 'image' || element.isDeleted) return []
    const fileId = element.fileId
    if (typeof fileId !== 'string' || element.status === 'error' || stored.has(fileId)) return []
    const dataUrl = files[fileId]?.dataURL
    if (!dataUrl || dataUrlByteLength(dataUrl) <= MAX_IMAGE_BYTES) return []
    return [fileId]
  })
}

export function scenePayloadSignature(data: string, files: Omit<DrawFile, 'drawingId'>[]): string {
  const filesSignature = files
    .map((file) => `${file.fileId}:${file.mimeType}:${hashString(file.dataUrl)}`)
    .join(',')
  return `${hashString(data)}|${filesSignature}`
}

export function prepareScene(content: SceneContent): PreparedScene {
  let budget = MAX_DRAWING_IMAGE_BYTES
  const files: PreparedScene['files'] = []
  for (const fileId of referencedFileIds(content.elements)) {
    const entry = content.files?.[fileId]
    const dataUrl = entry?.dataURL
    if (!dataUrl) continue
    const bytes = dataUrlByteLength(dataUrl)
    if (bytes > MAX_IMAGE_BYTES || bytes > budget) continue
    budget -= bytes
    files.push({
      fileId,
      mimeType: entry?.mimeType || 'image/png',
      dataUrl,
      createdAt: Date.now(),
    })
  }
  const stored = new Set(files.map((file) => file.fileId))
  const elements = content.elements.map((element) =>
    element.type === 'image' && typeof element.fileId === 'string' && !stored.has(element.fileId)
      ? { ...element, status: 'error' }
      : element,
  )
  const live = referencedFileIds(content.elements)
  return {
    data: JSON.stringify({
      type: content.type ?? 'excalidraw',
      version: content.version ?? 2,
      source: content.source ?? 'https://excalidraw.com',
      elements,
      appState: content.appState ?? {},
    }),
    searchText: sceneText(elements),
    files,
    skippedImages: [...live].filter((fileId) => !stored.has(fileId)).length,
  }
}

export function searchTextFromScene(data: string): string {
  return extractSceneText(data)
}

export function drawingMatches(drawing: DrawDrawing, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return drawing.name.toLowerCase().includes(needle) || drawing.searchText.toLowerCase().includes(needle)
}

export function visibleDrawings(
  drawings: DrawDrawing[],
  view: DrawView,
  query: string,
): DrawDrawing[] {
  return drawings
    .filter((drawing) => {
      if (view === 'trash') return drawing.trashedAt != null
      if (drawing.trashedAt != null) return false
      if (view === 'starred') return drawing.starred
      if (view === 'all' || view === 'home') return true
      return drawing.folderId === view
    })
    .filter((drawing) => drawingMatches(drawing, query))
}

export function galleryDrawings(
  drawings: DrawDrawing[],
  view: DrawView,
  query: string,
): DrawDrawing[] {
  const listed = visibleDrawings(drawings, view, query)
  if (view === 'home' && !query.trim()) return listed.slice(0, HOME_RECENT_LIMIT)
  return listed
}

export function folderById(folders: DrawFolder[], id: string | null): DrawFolder | undefined {
  return id ? folders.find((folder) => folder.id === id) : undefined
}

export function unfiledDrawings(drawings: DrawDrawing[]): DrawDrawing[] {
  return drawings.filter((drawing) => drawing.trashedAt == null && drawing.folderId == null)
}

/** Coarse “how long ago” used on Home cards, matching Excaliself’s gallery. */
export function formatAgo(at: number, now = Date.now()): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  if (days < 365) return `${Math.min(Math.floor(days / 30), 11)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}

export function visibleFolders(folders: DrawFolder[], view: DrawView): DrawFolder[] {
  if (view === 'trash') return folders.filter((folder) => folder.trashedAt != null)
  return folders.filter((folder) => folder.trashedAt == null)
}

export function childFolders(folders: DrawFolder[], parentId: string | null): DrawFolder[] {
  return folders
    .filter((folder) => folder.parentId === parentId && folder.trashedAt == null)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function sanitizeFileName(name: string): string {
  const trimmed = name.trim() || 'Untitled'
  return trimmed.replace(/[\\/:*?"<>|]/g, '-')
}

export function stripExtension(name: string): string {
  return name.replace(/\.(excalidrawlib|excalidraw|json|png|svg)$/i, '')
}

export function distinctFileNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    const dot = name.lastIndexOf('.')
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
    let unique = name
    for (let n = 2; used.has(unique.toLowerCase()); n += 1) unique = `${base} (${n})${ext}`
    used.add(unique.toLowerCase())
    return unique
  })
}

export function drawingIdFromSearch(search: string): string | null {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const id = query.get('id')
  return id && id.trim() ? id.trim() : null
}

export function openLibraryFromSearch(search: string): boolean {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return query.get('openLibrary') === '1'
}
