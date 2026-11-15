import type { LibraryFilter, LibrarySort, RecordingFolder, RecordingMeta } from './types'

export function searchRecordings(
  recordings: readonly RecordingMeta[],
  folders: readonly RecordingFolder[],
  query: string,
): RecordingMeta[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return [...recordings]
  const folderName = new Map(folders.map((folder) => [folder.id, folder.name.toLowerCase()]))
  return recordings.filter((item) => {
    if (item.name.toLowerCase().includes(needle)) return true
    if (item.description?.toLowerCase().includes(needle)) return true
    if (item.tags?.some((tag) => tag.toLowerCase().includes(needle))) return true
    if (item.folderId && folderName.get(item.folderId)?.includes(needle)) return true
    if (item.mimeType.toLowerCase().includes(needle)) return true
    return false
  })
}

export function filterRecordings(
  recordings: readonly RecordingMeta[],
  filter: LibraryFilter,
  folderId: string | null,
): RecordingMeta[] {
  let next = [...recordings]
  if (folderId) next = next.filter((item) => item.folderId === folderId)
  if (filter === 'watchLater') next = next.filter((item) => item.watchLater)
  return next
}

export function sortRecordings(recordings: readonly RecordingMeta[], sort: LibrarySort): RecordingMeta[] {
  const next = [...recordings]
  const byName = (a: RecordingMeta, b: RecordingMeta) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  switch (sort) {
    case 'oldest':
      return next.sort((a, b) => a.createdAt - b.createdAt)
    case 'name-asc':
      return next.sort(byName)
    case 'name-desc':
      return next.sort((a, b) => byName(b, a))
    case 'longest':
      return next.sort((a, b) => b.durationMs - a.durationMs)
    case 'shortest':
      return next.sort((a, b) => a.durationMs - b.durationMs)
    case 'largest':
      return next.sort((a, b) => b.size - a.size)
    case 'smallest':
      return next.sort((a, b) => a.size - b.size)
    default:
      return next.sort((a, b) => b.createdAt - a.createdAt)
  }
}

export function recordingsInFolder(recordings: readonly RecordingMeta[], folderId: string): RecordingMeta[] {
  return recordings.filter((item) => item.folderId === folderId)
}
