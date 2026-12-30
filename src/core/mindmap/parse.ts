import { parseDocument, type Document as YamlDocument } from 'yaml'

import {
  createLineIndex,
  makeIssue,
  pointerToSegments,
  withLocation,
  type MindMapIssue,
} from './errors'
import { LIMITS } from './limits'
import { migrateRaw, MIGRATIONS, type MigrationTable } from './migrate'
import { normalizeDocument } from './normalize'
import { codeForZodIssue, documentSchema, type RawDocument } from './schema'
import type { MindMapDocument } from './types'

export type InputFormat = 'json' | 'yaml' | 'auto'

export interface ParseOptions {
  format?: InputFormat
  migrations?: MigrationTable
}

export type ParseResult =
  | { ok: true; document: MindMapDocument; warnings: MindMapIssue[]; migratedFrom: number | null }
  | { ok: false; errors: MindMapIssue[]; warnings: MindMapIssue[] }

function resolveFormat(text: string, requested: InputFormat): 'json' | 'yaml' {
  if (requested !== 'auto') return requested
  return text.trimStart().startsWith('{') ? 'json' : 'yaml'
}

/** Maps a pointer to a line and column. Falls back to the parent when a key is missing. */
function createLocator(text: string): (pointer: string) => { line: number; column: number } {
  const lineAt = createLineIndex(text)
  let document: YamlDocument | undefined
  return (pointer) => {
    document ??= parseDocument(text)
    const segments = pointerToSegments(pointer)
    for (let count = segments.length; count >= 0; count -= 1) {
      try {
        const path = segments
          .slice(0, count)
          .map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment))
        const node = (count === 0 ? document.contents : document.getIn(path, true)) as
          { range?: readonly [number, number, number] } | null | undefined
        if (node?.range) return lineAt(node.range[0])
      } catch {
        // Keep walking toward the root.
      }
    }
    return { line: 1, column: 1 }
  }
}

function offsetFromJsonError(
  text: string,
  message: string,
): { line: number; column: number } | null {
  const lineColumn = /line (\d+) column (\d+)/.exec(message)
  if (lineColumn) return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) }
  const position = /position (\d+)/.exec(message)
  if (position) return createLineIndex(text)(Number(position[1]))
  return null
}

function parseJson(
  text: string,
): { ok: true; value: unknown } | { ok: false; issues: MindMapIssue[] } {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON'
    const at = offsetFromJsonError(text, message) ?? { line: 1, column: 1 }
    return {
      ok: false,
      issues: [{ ...makeIssue('PARSE_JSON', '', message), line: at.line, column: at.column }],
    }
  }
  // JSON.parse keeps the last of duplicate keys, which would lose data. YAML's parser reports duplicates.
  const duplicateCheck = parseDocument(text, { uniqueKeys: true })
  if (duplicateCheck.errors.length > 0) {
    return {
      ok: false,
      issues: duplicateCheck.errors.map((error) => {
        const at = error.linePos?.[0] ?? { line: 1, col: 1 }
        return { ...makeIssue('PARSE_JSON', '', error.message), line: at.line, column: at.col }
      }),
    }
  }
  return { ok: true, value }
}

function parseYaml(
  text: string,
): { ok: true; value: unknown } | { ok: false; issues: MindMapIssue[] } {
  const document = parseDocument(text, { uniqueKeys: true })
  const issues: MindMapIssue[] = []
  for (const error of document.errors) {
    const at = error.linePos?.[0] ?? { line: 1, col: 1 }
    issues.push({ ...makeIssue('PARSE_YAML', '', error.message), line: at.line, column: at.col })
  }
  for (const warning of document.warnings) {
    const at = warning.linePos?.[0] ?? { line: 1, col: 1 }
    issues.push({
      ...makeIssue('PARSE_YAML', '', `${warning.message} (warnings are treated as errors)`),
      line: at.line,
      column: at.col,
    })
  }
  if (issues.length > 0) return { ok: false, issues }
  try {
    return { ok: true, value: document.toJS({ maxAliasCount: LIMITS.maxYamlAliases }) }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid YAML'
    const code = /alias/i.test(message) ? 'LIMIT_EXCEEDED' : 'PARSE_YAML'
    return { ok: false, issues: [makeIssue(code, '', message)] }
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Parses and validates JSON or YAML text into the canonical document.
 * Errors block creation (all-or-nothing). Warnings (unknown keys, migrations) do not.
 */
export function parseMindMapText(text: string, options: ParseOptions = {}): ParseResult {
  const locate = createLocator(text)
  const fail = (issues: MindMapIssue[], warnings: MindMapIssue[] = []): ParseResult => ({
    ok: false,
    errors: withLocation(issues, locate),
    warnings: withLocation(warnings, locate),
  })

  if (new TextEncoder().encode(text).length > LIMITS.maxInputBytes) {
    return fail([
      makeIssue(
        'LIMIT_EXCEEDED',
        '',
        `input is larger than ${LIMITS.maxInputBytes / (1024 * 1024)} MB`,
      ),
    ])
  }

  const format = resolveFormat(text, options.format ?? 'auto')
  const parsed = format === 'json' ? parseJson(text) : parseYaml(text)
  if (!parsed.ok) return fail(parsed.issues)

  if (!isPlainObject(parsed.value)) {
    return fail([makeIssue('INVALID_TYPE', '', 'the document must be a JSON or YAML object')])
  }

  const migration = migrateRaw(parsed.value, options.migrations ?? MIGRATIONS)
  if (migration.issues.length > 0) return fail(migration.issues)

  const validated = documentSchema.safeParse(migration.raw, { reportInput: true })
  if (!validated.success) {
    const issues = validated.error.issues.map((issue) => {
      const pointer = issue.path.map((segment) => String(segment))
      const path = pointer.length
        ? `/${pointer.map((s) => s.replace(/~/g, '~0').replace(/\//g, '~1')).join('/')}`
        : ''
      return makeIssue(
        codeForZodIssue(issue as Parameters<typeof codeForZodIssue>[0]),
        path,
        issue.message,
        {
          hint: (issue as { hint?: string }).hint,
        },
      )
    })
    return fail(issues)
  }

  const normalized = normalizeDocument(validated.data as RawDocument)
  const errors = normalized.issues.filter((issue) => issue.severity === 'error')
  const warnings = normalized.issues.filter((issue) => issue.severity === 'warning')
  if (errors.length > 0) return fail(errors, warnings)

  return {
    ok: true,
    document: normalized.document,
    warnings: withLocation(
      [...migration.issues.filter((issue) => issue.severity === 'warning'), ...warnings],
      locate,
    ),
    migratedFrom: migration.migratedFrom,
  }
}
