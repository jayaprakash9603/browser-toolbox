import { describe, expect, it } from 'vitest'

import { parseMindMapText } from '@/core/mindmap'
import { buildEcosystem, computeStats, type SampleTopic } from '@/core/mindmap/sample/ecosystem'

describe('software ecosystem sample map', () => {
  const document = buildEcosystem()
  const text = JSON.stringify(document)
  const stats = computeStats(document)

  it('is valid for the app importer', () => {
    const parsed = parseMindMapText(text, { format: 'json' })
    expect(parsed.ok ? 'ok' : JSON.stringify(parsed.errors.slice(0, 3))).toBe('ok')
  })

  it('meets the size and structure targets', () => {
    expect(stats.topics).toBeGreaterThanOrEqual(1500)
    expect(stats.majorBranches).toBe(30)
    expect(stats.maxDepth).toBeGreaterThanOrEqual(6)
    expect(stats.relations).toBeGreaterThanOrEqual(100)
    expect(stats.crossBranchRelations).toBe(stats.relations)
    expect(stats.notes).toBeGreaterThanOrEqual(200)
    expect(stats.tasks).toBeGreaterThanOrEqual(100)
    expect(stats.externalLinks).toBeGreaterThanOrEqual(100)
    expect(stats.iconTopics).toBeGreaterThanOrEqual(50)
    expect(stats.styledTopics).toBeGreaterThanOrEqual(50)
    expect(stats.maxChildren).toBeGreaterThanOrEqual(20)
    expect(stats.largestBranchDescendants).toBeGreaterThanOrEqual(100)
  })

  it('keeps every id unique and every relation endpoint valid', () => {
    const ids = new Set<string>()
    const visit = (topic: SampleTopic) => {
      expect(ids.has(topic.id)).toBe(false)
      ids.add(topic.id)
      topic.children.forEach(visit)
    }
    visit(document.root)
    expect(ids.size).toBe(stats.topics)
    const relationKeys = new Set<string>()
    for (const relation of document.relations) {
      expect(ids.has(relation.from)).toBe(true)
      expect(ids.has(relation.to)).toBe(true)
      expect(relation.from).not.toBe(relation.to)
      const key = `${relation.from}>${relation.to}`
      expect(relationKeys.has(key)).toBe(false)
      relationKeys.add(key)
    }
  })

  it('is deterministic for the same seed', () => {
    expect(JSON.stringify(buildEcosystem())).toBe(text)
  })
})
