import { describe, expect, it } from 'vitest'

import { createEmptyDocument, parseMindMapText, type MindMapDocument } from '@/core/mindmap'
import { exportDocument, lossesFor } from '@/core/mindmap/io/export'
import {
  escapeXml,
  exportOpml,
  importXmlText,
  looksLikeXml,
  rejectDtdOrEntities,
} from '@/core/mindmap/io/xml'
import { parseAny } from '@/core/mindmap/importer'
import { exportMindMapPdf } from '@/core/mindmap/io/pdf'

function sample(): MindMapDocument {
  const document = createEmptyDocument('Plan & <review>')
  document.root.text = 'Plan & <review>'
  document.root.children = [
    {
      id: 'a',
      text: 'Scope "draft"',
      notes: 'Line one\nLine two & more',
      link: { url: 'https://example.com/?a=1&b=2' },
      children: [{ id: 'b', text: "Child 'x'", children: [] }],
    },
    { id: 'c', text: 'Other', children: [] },
  ]
  return document
}

describe('OPML export and import', () => {
  it('round-trips text, notes, nested topics and safe URLs', () => {
    const xml = exportOpml(sample())
    const result = importXmlText(xml)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.format).toBe('opml')
    const root = result.document.root
    expect(root.text).toBe('Plan & <review>')
    expect(root.children.map((child) => child.text)).toEqual(['Scope "draft"', 'Other'])
    const scope = root.children[0]
    expect(scope.notes).toBe('Line one\nLine two & more')
    expect(scope.link).toEqual({ url: 'https://example.com/?a=1&b=2' })
    expect(scope.children[0].text).toBe("Child 'x'")
  })

  it('drops unsafe URLs on import', () => {
    const xml = `<?xml version="1.0"?><opml version="2.0"><head><title>T</title></head><body>
      <outline text="Bad" url="javascript:alert(1)"/></body></opml>`
    const result = importXmlText(xml)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.document.root.link).toBeUndefined()
  })

  it('wraps several top-level outlines under a titled root', () => {
    const xml = `<opml version="2.0"><head><title>Two</title></head><body>
      <outline text="One"/><outline text="Two"/></body></opml>`
    const result = importXmlText(xml)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.document.root.text).toBe('Two')
    expect(result.document.root.children.map((c) => c.text)).toEqual(['One', 'Two'])
  })

  it('rejects an OPML file with no outline items', () => {
    const result = importXmlText('<opml version="2.0"><head/><body/></opml>')
    expect(result.ok).toBe(false)
  })

  it('escapes control characters that XML cannot carry', () => {
    expect(escapeXml('a\u0001b<c>&"\'')).toBe('ab&lt;c&gt;&amp;&quot;&apos;')
  })
})

describe('DTD and entity rejection', () => {
  it('rejects DOCTYPE declarations before parsing', () => {
    const xml =
      '<?xml version="1.0"?><!DOCTYPE opml [<!ENTITY x "y">]><opml version="2.0"><body/></opml>'
    expect(rejectDtdOrEntities(xml)).not.toBeNull()
    const result = importXmlText(xml)
    expect(result.ok).toBe(false)
  })

  it('rejects entity declarations with a lowercase doctype', () => {
    expect(rejectDtdOrEntities('<!doctype x><a/>')).not.toBeNull()
    expect(rejectDtdOrEntities('<!ENTITY a "b">')).not.toBeNull()
  })
})

describe('FreeMind import (read only)', () => {
  it('reads node text, nested nodes, text-only notes and safe links', () => {
    const mm = `<map version="1.0.1">
      <node TEXT="Root idea">
        <node TEXT="Child" LINK="https://example.com">
          <richcontent TYPE="NOTE"><html><body><p>Note body</p></body></html></richcontent>
        </node>
        <node TEXT="Bad link" LINK="javascript:alert(1)"/>
      </node>
    </map>`
    const result = importXmlText(mm)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.format).toBe('freemind')
    const root = result.document.root
    expect(root.text).toBe('Root idea')
    expect(root.children[0].link).toEqual({ url: 'https://example.com' })
    expect(root.children[0].notes).toContain('Note body')
    expect(root.children[1].link).toBeUndefined()
  })

  it('rejects an unknown XML root', () => {
    expect(importXmlText('<svg/>').ok).toBe(false)
  })
})

describe('format detection and the shared parse path', () => {
  it('detects markup only when text starts with <', () => {
    expect(looksLikeXml('  <opml/>')).toBe(true)
    expect(looksLikeXml('{"a":1}')).toBe(false)
    expect(looksLikeXml('title: x')).toBe(false)
  })

  it('parses OPML text through parseAny under auto and then validates it', () => {
    const parsed = parseAny(exportOpml(sample()), 'auto')
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.document.root.children.length).toBe(2)
  })

  it('reports malformed XML as PARSE_XML', () => {
    const parsed = parseAny('<opml><body>', 'auto')
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors[0].code).toBe('PARSE_XML')
  })

  it('keeps JSON and YAML on the existing path', () => {
    const json = JSON.stringify(createEmptyDocument('J'))
    expect(parseMindMapText(json, { format: 'auto' }).ok).toBe(true)
    expect(parseAny(json, 'auto').ok).toBe(true)
  })
})

describe('OPML export reporting', () => {
  it('does not report notes or URL links as losses for OPML', () => {
    const losses = lossesFor(sample(), 'opml').map((loss) => loss.feature)
    expect(losses).not.toContain('notes')
    expect(losses).toContain('layout')
  })

  it('exports the OPML text with its MIME type and extension', () => {
    const result = exportDocument(sample(), 'opml')
    expect(result.extension).toBe('opml')
    expect(result.mime).toBe('text/x-opml')
    expect(result.text.startsWith('<?xml')).toBe(true)
  })
})
describe('PDF outline export', () => {
  it('reports layout as lost but keeps notes', () => {
    const losses = lossesFor(sample(), 'pdf').map((loss) => loss.feature)
    expect(losses).toContain('layout')
    expect(losses).not.toContain('notes')
  })

  it('produces a PDF blob', async () => {
    const blob = await exportMindMapPdf(sample())
    expect(blob.size).toBeGreaterThan(100)
    const head = await blob.slice(0, 5).text()
    expect(head).toBe('%PDF-')
  })
})
