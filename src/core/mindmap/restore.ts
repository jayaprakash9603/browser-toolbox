import { parseMindMapText } from './parse'
import { getMap, saveMap } from './repository'
import { MindMapStoreError } from './store'
import { listVersions, recordVersion } from './versions'
import type { MindMapDocument } from './types'

/** Parses a stored version's document, or returns the first validation message. */
export function parseVersionDocument(
  text: string,
): { ok: true; document: MindMapDocument } | { ok: false; message: string } {
  const parsed = parseMindMapText(text, { format: 'json' })
  if (!parsed.ok) return { ok: false, message: parsed.errors[0]?.message ?? 'Invalid version' }
  return { ok: true, document: parsed.document }
}

/**
 * Makes an older version current. The content being replaced is first kept as a `restore` version,
 * so the restore itself can be undone from the same list. The save checks the revision it read.
 */
export async function restoreVersion(
  mapId: string,
  versionId: string,
  now = Date.now(),
): Promise<number> {
  const versions = await listVersions(mapId)
  const version = versions.find((item) => item.id === versionId)
  if (!version) throw new MindMapStoreError('NOT_FOUND', 'That version no longer exists.')
  const parsed = parseVersionDocument(version.document)
  if (!parsed.ok) throw new MindMapStoreError('INVALID', parsed.message)
  const current = await getMap(mapId, now)
  if (!current) throw new MindMapStoreError('NOT_FOUND', 'This mind map no longer exists.')
  await recordVersion(mapId, 'restore', now)
  const saved = await saveMap(mapId, parsed.document, current.rev, now)
  return saved.rev
}
