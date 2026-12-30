import { describe, expect, it } from 'vitest'

import { createEmptyDocument, type MindMapDocument, type MindMapRelation } from '@/core/mindmap'
import { countSubtree, subtreeHasContent, topicHasContent } from '@/core/mindmap/tree'
import { parseMindMapText } from '@/core/mindmap'
import {
  arrowToRelation,
  DASH_TO_SVG,
  documentToEngineData,
  engineDataToDocument,
  relationToArrow,
  svgToDash,
} from '@/mindmap-host/adapter'

function docWithRelations(relations: MindMapRelation[]): MindMapDocument {
  const document = createEmptyDocument('Relations')
  document.root.children = [
    { id: 'a', text: 'A', children: [] },
    { id: 'b', text: 'B', children: [{ id: 'c', text: 'C', children: [] }] },
  ]
  document.relations = relations
  return document
}

describe('relation mapping', () => {
  it('maps dash styles to SVG and back', () => {
    for (const dash of ['solid', 'dashed', 'dotted'] as const) {
      expect(svgToDash(DASH_TO_SVG[dash])).toBe(dash)
    }
    expect(svgToDash(undefined)).toBe('dashed')
  })

  it('round-trips a relation through an engine arrow', () => {
    const relation: MindMapRelation = {
      id: 'r1',
      from: 'a',
      to: 'b',
      label: 'depends on',
      arrows: 'both',
      dash: 'dotted',
    }
    const arrow = relationToArrow(relation)
    expect(arrow).toEqual({
      id: 'r1',
      label: 'depends on',
      from: 'a',
      to: 'b',
      bidirectional: true,
      style: { strokeDasharray: '2,4' },
    })
    expect(arrowToRelation(arrow)).toEqual(relation)
  })

  it('keeps extensions from the base relation with the same id', () => {
    const base: MindMapRelation = {
      id: 'r1',
      from: 'a',
      to: 'b',
      arrows: 'end',
      dash: 'solid',
      extensions: { x: 1 },
    }
    expect(arrowToRelation({ id: 'r1', label: '', from: 'a', to: 'b' }, base).extensions).toEqual({
      x: 1,
    })
  })

  it('sends relations to the engine and reads them back unchanged', () => {
    const document = docWithRelations([
      { id: 'r1', from: 'a', to: 'c', arrows: 'end', dash: 'solid' },
    ])
    const data = documentToEngineData(document)
    expect(data.arrows).toHaveLength(1)
    const back = engineDataToDocument(data, document)
    expect(back.relations).toEqual(document.relations)
    expect(parseMindMapText(JSON.stringify(back), { format: 'json' }).ok).toBe(true)
  })

  it('drops relations whose endpoint no longer exists when reading back', () => {
    const document = docWithRelations([
      { id: 'r1', from: 'a', to: 'c', arrows: 'end', dash: 'solid' },
      { id: 'r2', from: 'a', to: 'gone', arrows: 'end', dash: 'solid' },
    ])
    const data = documentToEngineData(document)
    const withDeleted = engineDataToDocument(data, document)
    expect(withDeleted.relations.map((relation) => relation.id)).toEqual(['r1'])
  })

  it('falls back to base relations when the engine reports none', () => {
    const document = docWithRelations([
      { id: 'r1', from: 'a', to: 'b', arrows: 'end', dash: 'solid' },
    ])
    const back = engineDataToDocument(
      { nodeData: documentToEngineData(document).nodeData },
      document,
    )
    expect(back.relations).toEqual(document.relations)
  })
})

describe('delete helpers', () => {
  it('counts a subtree including its root', () => {
    expect(countSubtree(docWithRelations([]).root.children[1])).toBe(2)
  })

  it('flags content that deleting would lose', () => {
    expect(topicHasContent({ id: 'x', text: 'x', children: [] })).toBe(false)
    expect(topicHasContent({ id: 'x', text: 'x', children: [], notes: '   ' })).toBe(false)
    expect(topicHasContent({ id: 'x', text: 'x', children: [], notes: 'keep' })).toBe(true)
    expect(topicHasContent({ id: 'x', text: 'x', children: [], task: { status: 'todo' } })).toBe(
      true,
    )
  })

  it('looks through the whole subtree for content', () => {
    const plain = { id: 'p', text: 'p', children: [{ id: 'q', text: 'q', children: [] }] }
    const nested = {
      id: 'p',
      text: 'p',
      children: [{ id: 'q', text: 'q', children: [], tags: ['t'] }],
    }
    expect(subtreeHasContent(plain)).toBe(false)
    expect(subtreeHasContent(nested)).toBe(true)
  })
})
