import { makeIssue } from './errors'
import { parseMindMapText, type ParseResult, type InputFormat } from './parse'
import { importXmlText, looksLikeXml } from './io/xml'
import { createMap, getMap, saveMap } from './repository'
import { MindMapStoreError } from './store'
import { recordVersion } from './versions'

export type ImportMode = 'new' | 'replace'

/**
 * JSON and YAML go straight to the validator. Text that starts with markup is read as OPML or
 * FreeMind, converted to a document, and then validated by the same JSON path.
 */
export function parseAny(text: string, format: InputFormat): ParseResult {
  if (format === 'auto' && looksLikeXml(text)) {
    const xml = importXmlText(text)
    if (!xml.ok)
      return { ok: false, errors: [makeIssue('PARSE_XML', '', xml.message)], warnings: [] }
    return parseMindMapText(JSON.stringify(xml.document), { format: 'json' })
  }
  return parseMindMapText(text, { format })
}

export type ParseSuccess = Extract<ParseResult, { ok: true }>
export type ParseFailure = Extract<ParseResult, { ok: false }>

export interface ImportOutcome {
  ok: true
  mapId: string
  rev: number
  warnings: ParseSuccess['warnings']
  /** Version id of the snapshot taken before a replace, so the user can get the old content back. */
  snapshotId: string | null
}

/**
 * Validates `text` and applies it.
 * - `new` creates a map and never touches existing data.
 * - `replace` snapshots the current content first (reason `pre-import`), then saves, so a bad or
 *   unwanted import is recoverable from Versions.
 * Nothing is written when validation fails (all-or-nothing).
 */
export async function importMapText(
  text: string,
  options: { mode: ImportMode; mapId?: string; format?: InputFormat; now?: number },
): Promise<ImportOutcome | { ok: false; errors: ParseFailure['errors'] }> {
  const now = options.now ?? Date.now()
  const parsed = parseAny(text, options.format ?? 'auto')
  if (!parsed.ok) return { ok: false, errors: parsed.errors }

  if (options.mode === 'new') {
    const record = await createMap(parsed.document, now)
    return {
      ok: true,
      mapId: record.id,
      rev: record.rev,
      warnings: parsed.warnings,
      snapshotId: null,
    }
  }

  if (!options.mapId)
    throw new MindMapStoreError('INVALID', 'A map id is required to replace content.')
  const current = await getMap(options.mapId, now)
  if (!current) throw new MindMapStoreError('NOT_FOUND', 'This mind map no longer exists.')
  const snapshotId = await recordVersion(options.mapId, 'pre-import', now)
  const saved = await saveMap(options.mapId, parsed.document, current.rev, now)
  return { ok: true, mapId: saved.id, rev: saved.rev, warnings: parsed.warnings, snapshotId }
}
