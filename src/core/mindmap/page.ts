import { createEmptyDocument } from './factory'
import { createMap, getLastMapId, getMap, listMaps } from './repository'

/** Full-tab editor URL. Falls back to a relative path outside the extension (tests, dev server). */
export function mindMapPageUrl(id: string, topicId?: string): string {
  const topic = topicId ? `&topic=${encodeURIComponent(topicId)}` : ''
  const path = `mindmap.html?id=${encodeURIComponent(id)}${topic}`
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) return chrome.runtime.getURL(path)
  return path
}

/**
 * Picks the map to open: the requested id if it exists, else the last opened map, else the most
 * recently edited live map, else a new empty map.
 */
export async function resolveOpenMapId(preferredId?: string | null): Promise<string> {
  if (preferredId && (await getMap(preferredId))) return preferredId
  const lastId = await getLastMapId()
  if (lastId && (await getMap(lastId))) return lastId
  const recent = (await listMaps())[0]
  if (recent) return recent.id
  const created = await createMap(createEmptyDocument())
  return created.id
}
