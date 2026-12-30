import { beforeEach, describe, expect, it } from 'vitest'

import { createEmptyDocument, parseMindMapText, type MindMapDocument } from '@/core/mindmap'
import { exportDocument, escapeMarkdown, lossesFor } from '@/core/mindmap/io/export'
import { fileBaseName } from '@/core/mindmap/io/download'
import { importMapText } from '@/core/mindmap/importer'
import { createMap, getMap, saveMap } from '@/core/mindmap/repository'
import { listVersions } from '@/core/mindmap/versions'
import { resetMindMapStoreForTests } from '@/core/mindmap/store'

const T0 = Date.UTC(2026, 0, 1)

function richDocument(): MindMapDocument {
  const document = createEmptyDocument('Launch *plan*')
  document.layout = 'right'
  document.root.children = [
    {
      id: 'a',
      text: 'Scope [draft]',
      notes: 'Remember **edge** cases',
      task: { status: 'doing' },
      icons: ['star'],
      tags: ['q3'],
      link: { url: 'https://example.com/spec' },
      children: [{ id: 'b', text: 'Child', children: [], collapsed: true }],
    },
    { id: 'c', text: 'Other', children: [], link: { topic: 'a' } },
  ]
  return document
}

describe('mind map exporters', () => {
  it('round-trips JSON and YAML without loss', () => {
    const document = richDocument()
    for (const format of ['json', 'yaml'] as const) {
      const exported = exportDocument(document, format)
      expect(exported.losses).toEqual([])
      const parsed = parseMindMapText(exported.text, { format })
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(parsed.document).toEqual(document)
    }
  })

  it('reports what Markdown and plain text drop', () => {
    const losses = lossesFor(richDocument(), 'markdown')
    const byFeature = Object.fromEntries(losses.map((item) => [item.feature, item.count]))
    expect(byFeature).toMatchObject({
      layout: 1,
      notes: 1,
      tasks: 1,
      icons: 1,
      tags: 1,
      topicLinks: 1,
      collapsed: 1,
    })
    expect(byFeature.relations).toBeUndefined()
    expect(lossesFor(richDocument(), 'text')).toEqual(losses)
  })

  it('writes a Markdown outline with escaped titles and keeps link URLs', () => {
    const { text } = exportDocument(richDocument(), 'markdown')
    expect(text.startsWith('# Launch \\*plan\\*\n')).toBe(true)
    expect(text).toContain('- [Scope \\[draft\\]](https://example.com/spec)')
    expect(text).toContain('  - Child')
    expect(text).not.toContain('Remember')
  })

  it('writes a plain outline without escapes', () => {
    const { text } = exportDocument(richDocument(), 'text')
    expect(text).toContain('- Scope [draft] (https://example.com/spec)')
    expect(text).toContain('  - Child')
  })

  it('escapes Markdown control characters', () => {
    expect(escapeMarkdown('a*b_c`d<e>f\\g')).toBe('a\\*b\\_c\\`d\\<e\\>f\\\\g')
  })

  it('derives a safe file name from the title', () => {
    expect(fileBaseName('a/b:c*d  ')).toBe('a b c d')
    expect(fileBaseName('   ')).toBe('mind-map')
  })
})

describe('importMapText', () => {
  beforeEach(async () => {
    await resetMindMapStoreForTests()
  })

  it('creates a new map from valid JSON', async () => {
    const source = richDocument()
    const outcome = await importMapText(JSON.stringify(source), { mode: 'new', now: T0 })
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshotId).toBeNull()
    const stored = await getMap(outcome.mapId)
    expect(stored?.title).toBe('Launch *plan*')
  })

  it('leaves the map untouched when validation fails', async () => {
    const record = await createMap(createEmptyDocument('Keep me'), T0)
    const outcome = await importMapText('{"schemaVersion": 1,', {
      mode: 'replace',
      mapId: record.id,
      now: T0 + 1000,
    })
    expect(outcome.ok).toBe(false)
    const after = await getMap(record.id)
    expect(after?.rev).toBe(record.rev)
    expect(await listVersions(record.id)).toHaveLength(0)
  })

  it('snapshots the current content before replacing it', async () => {
    const record = await createMap(createEmptyDocument('Before'), T0)
    const replacement = createEmptyDocument('After')
    const outcome = await importMapText(JSON.stringify(replacement), {
      mode: 'replace',
      mapId: record.id,
      now: T0 + 1000,
    })
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshotId).not.toBeNull()
    const versions = await listVersions(record.id)
    expect(versions).toHaveLength(1)
    expect(versions[0]).toMatchObject({ reason: 'pre-import', title: 'Before' })
    expect((await getMap(record.id))?.title).toBe('After')
  })

  it('uses the revision it reads, so a concurrent edit is detected', async () => {
    const record = await createMap(createEmptyDocument('Race'), T0)
    const edited = await saveMap(
      record.id,
      { ...createEmptyDocument('Race'), title: 'Race edited' },
      record.rev,
      T0 + 1,
    )
    expect(edited.rev).toBeGreaterThan(record.rev)
    const outcome = await importMapText(JSON.stringify(createEmptyDocument('Imported')), {
      mode: 'replace',
      mapId: record.id,
      now: T0 + 2,
    })
    expect(outcome.ok).toBe(true)
    expect((await getMap(record.id))?.title).toBe('Imported')
  })
})
