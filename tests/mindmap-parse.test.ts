import { describe, expect, it } from 'vitest'

import { createEmptyDocument, LIMITS, parseMindMapText } from '@/core/mindmap'
import { migrateRaw } from '@/core/mindmap/migrate'

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

function json(value: unknown): string {
  return JSON.stringify(value)
}

const minimal = {
  format: 'browser-toolbox-mindmap',
  schemaVersion: 1,
  root: { id: 'root', text: 'Plan', children: [{ id: 'a', text: 'Alpha' }] },
}

function codes(result: ReturnType<typeof parseMindMapText>): string[] {
  return result.ok ? [] : result.errors.map((issue) => issue.code)
}

describe('parseMindMapText', () => {
  it('parses minimal JSON and applies defaults', () => {
    const result = parseMindMapText(json(minimal))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.document.title).toBe('Plan')
    expect(result.document.layout).toBe('side')
    expect(result.document.theme).toBe('light')
    expect(result.document.relations).toEqual([])
    expect(result.migratedFrom).toBeNull()
  })

  it('parses YAML with auto detection', () => {
    const yaml = [
      'format: browser-toolbox-mindmap',
      'schemaVersion: 1',
      'root:',
      '  id: root',
      '  text: Plan',
      '  children:',
      '    - id: a',
      '      text: Alpha',
    ].join('\n')
    const result = parseMindMapText(yaml)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.document.root.children[0].text).toBe('Alpha')
  })

  it('round-trips an empty document created by the factory', () => {
    const document = createEmptyDocument('Round trip')
    const result = parseMindMapText(json(document))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.document).toEqual(document)
  })

  it('reports JSON syntax errors with line and column', () => {
    const result = parseMindMapText('{\n  "format": \n}')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0].code).toBe('PARSE_JSON')
    expect(result.errors[0].line).toBeGreaterThan(0)
    expect(result.errors[0].column).toBeGreaterThan(0)
  })

  it('rejects duplicate keys in JSON instead of losing data', () => {
    const duplicated =
      '{"format":"browser-toolbox-mindmap","format":"x","schemaVersion":1,"root":{"text":"a"}}'
    expect(codes(parseMindMapText(duplicated))).toContain('PARSE_JSON')
  })

  it('rejects oversized input before parsing', () => {
    const big = 'x'.repeat(LIMITS.maxInputBytes + 1)
    expect(codes(parseMindMapText(big))).toEqual(['LIMIT_EXCEEDED'])
  })

  it('rejects YAML alias bombs', () => {
    const aliases = Array.from({ length: LIMITS.maxYamlAliases + 50 }, () => '*base').join(', ')
    const yaml = `base: &base [1, 2, 3]\nlist: [${aliases}]\nformat: browser-toolbox-mindmap\nschemaVersion: 1\nroot:\n  text: a\n`
    expect(parseMindMapText(yaml, { format: 'yaml' }).ok).toBe(false)
  })

  it('rejects a document from a newer schema version', () => {
    expect(codes(parseMindMapText(json({ ...minimal, schemaVersion: 2 })))).toEqual([
      'UNSUPPORTED_VERSION',
    ])
  })

  it('rejects non-object documents', () => {
    expect(codes(parseMindMapText('[1, 2, 3]'))).toEqual(['INVALID_TYPE'])
  })

  it('reports a missing root with a JSON Pointer path', () => {
    const result = parseMindMapText(json({ format: 'browser-toolbox-mindmap', schemaVersion: 1 }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(
      result.errors.some((issue) => issue.path === '/root' && issue.code === 'MISSING_REQUIRED'),
    ).toBe(true)
  })

  it('warns on unknown keys and keeps them under extensions', () => {
    const result = parseMindMapText(
      json({ ...minimal, root: { id: 'root', text: 'Plan', mystery: 42 } }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.warnings.map((issue) => issue.code)).toContain('UNKNOWN_KEY')
    expect(result.document.root.extensions).toEqual({ mystery: 42 })
  })

  it('blocks javascript: links', () => {
    const doc = {
      ...minimal,
      root: { id: 'root', text: 'Plan', link: { url: 'javascript:alert(1)' } },
    }
    expect(codes(parseMindMapText(json(doc)))).toContain('UNSAFE_URL')
  })

  it('allows https links', () => {
    const doc = {
      ...minimal,
      root: { id: 'root', text: 'Plan', link: { url: 'https://example.com/a' } },
    }
    expect(parseMindMapText(json(doc)).ok).toBe(true)
  })

  it('reports duplicate topic ids', () => {
    const doc = {
      ...minimal,
      root: {
        id: 'root',
        text: 'Plan',
        children: [
          { id: 'a', text: 'x' },
          { id: 'a', text: 'y' },
        ],
      },
    }
    expect(codes(parseMindMapText(json(doc)))).toContain('DUPLICATE_ID')
  })

  it('reports links and relations that point to unknown topics', () => {
    const doc = {
      ...minimal,
      root: { id: 'root', text: 'Plan', link: { topic: 'missing' } },
      relations: [{ id: 'r1', from: 'root', to: 'ghost' }],
    }
    const found = codes(parseMindMapText(json(doc)))
    expect(found.filter((code) => code === 'UNKNOWN_REF')).toHaveLength(2)
  })

  it('rejects bidi override characters in topic text', () => {
    const doc = { ...minimal, root: { id: 'root', text: 'Plan\u202Eevil' } }
    expect(codes(parseMindMapText(json(doc)))).toContain('INVALID_TYPE')
  })

  it('rejects blank topic text', () => {
    const doc = { ...minimal, root: { id: 'root', text: '   ' } }
    expect(codes(parseMindMapText(json(doc)))).toContain('OUT_OF_RANGE')
  })

  it('generates ids that match the id pattern when omitted', () => {
    const doc = {
      format: 'browser-toolbox-mindmap',
      schemaVersion: 1,
      root: { text: 'Plan', children: [{ text: 'A' }] },
    }
    const result = parseMindMapText(json(doc))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(ID_PATTERN.test(result.document.root.id)).toBe(true)
    expect(ID_PATTERN.test(result.document.root.children[0].id)).toBe(true)
  })
})

describe('migrateRaw', () => {
  it('passes current-version documents through', () => {
    const outcome = migrateRaw({ schemaVersion: 1 })
    expect(outcome.issues).toEqual([])
    expect(outcome.migratedFrom).toBeNull()
  })

  it('rejects missing or invalid versions', () => {
    expect(migrateRaw({}).issues[0].code).toBe('MISSING_REQUIRED')
    expect(migrateRaw({ schemaVersion: 0 }).issues[0].code).toBe('INVALID_TYPE')
  })

  it('runs registered migrations in order', () => {
    const table = { 1: (raw: Record<string, unknown>) => ({ ...raw, schemaVersion: 2 }) }
    const outcome = migrateRaw({ schemaVersion: 1 }, table, 2)
    expect(outcome.migratedFrom).toBe(1)
    expect(outcome.raw.schemaVersion).toBe(2)
    expect(outcome.issues).toEqual([])
  })
})
