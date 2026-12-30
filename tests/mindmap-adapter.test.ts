import { describe, expect, it } from 'vitest'

import {
  ICON_IDS,
  LAYOUTS,
  parseMindMapText,
  type MindMapDocument,
  type MindMapTopic,
} from '@/core/mindmap'
import {
  BT_META_KEY,
  documentToEngineData,
  engineDataToDocument,
  layoutFromDirection,
  topicToNode,
} from '@/mindmap-host/adapter'

/** Deterministic PRNG so failures reproduce from the seed. */
function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TEXTS = [
  'Plan',
  'Launch 🚀 now',
  '中文主题',
  '<img src=x onerror=alert(1)>',
  'a & b "quoted" \'single\'',
  'javascript:alert(1)',
  '<script>alert(1)</script>',
  'trailing spaces are trimmed',
]

function randomDocument(seed: number): MindMapDocument {
  const rand = mulberry32(seed)
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]
  let counter = 0
  const hex = (length: number) =>
    Array.from({ length }, () => Math.floor(rand() * 16).toString(16)).join('')

  const makeTopic = (depth: number): MindMapTopic => {
    counter += 1
    const topic: MindMapTopic = {
      id: `t${counter}`,
      text: pick(TEXTS).trim() || 'x',
      children: [],
    }
    if (rand() < 0.4) topic.notes = `line one\nline "two" <b>${counter}</b>`
    if (rand() < 0.2) topic.collapsed = true
    if (rand() < 0.3) topic.icons = [pick(ICON_IDS), pick(ICON_IDS)]
    if (rand() < 0.3) topic.tags = ['alpha', 'beta 2']
    if (rand() < 0.3)
      topic.task = {
        status: pick(['todo', 'doing', 'done', 'blocked'] as const),
        progress: 40,
        priority: 2,
        due: '2026-06-01',
      }
    if (rand() < 0.2) topic.link = { url: 'https://example.com/x?y=1' }
    if (rand() < 0.2) topic.image = { src: `asset:${hex(64)}`, width: 120, height: 80 }
    if (rand() < 0.2)
      topic.style = { fill: '#ffaa00', color: '#112233', fontWeight: 700, fontSize: 14 }
    if (rand() < 0.1) topic.extensions = { custom: { nested: [1, 2, 3] }, 'task.mystery': 'kept' }
    if (depth < 4) {
      const count = Math.floor(rand() * 4)
      for (let index = 0; index < count; index += 1) topic.children.push(makeTopic(depth + 1))
    }
    return topic
  }

  return {
    format: 'browser-toolbox-mindmap',
    schemaVersion: 1,
    title: 'Generated',
    layout: pick(LAYOUTS),
    theme: 'light',
    root: makeTopic(0),
    relations: [],
    extensions: {},
  }
}

/** Mimics Mind Elixir's getData(): a JSON copy with `parent` links removed. */
function engineCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (key, val) => (key === 'parent' ? undefined : val))) as T
}

describe('Mind Elixir adapter round trip', () => {
  it.each(Array.from({ length: 80 }, (_, index) => index + 1))(
    'preserves generated map %i',
    (seed) => {
      const document = randomDocument(seed)
      const back = engineDataToDocument(engineCopy(documentToEngineData(document)), document)
      expect(back).toEqual(document)
    },
  )

  it('keeps every generated map valid under the parser', () => {
    for (const seed of [3, 17, 42]) {
      const document = randomDocument(seed)
      const result = parseMindMapText(
        JSON.stringify(engineDataToDocument(engineCopy(documentToEngineData(document)), document)),
      )
      expect(result.ok).toBe(true)
    }
  })

  it('round-trips every layout through the engine direction', () => {
    for (const layout of LAYOUTS) {
      const document = { ...randomDocument(7), layout }
      const data = engineCopy(documentToEngineData(document))
      expect(engineDataToDocument(data, document).layout).toBe(layout)
    }
  })

  it('maps unknown engine directions to no layout change', () => {
    expect(layoutFromDirection(undefined)).toBeUndefined()
    expect(layoutFromDirection(99)).toBeUndefined()
  })
})

describe('Mind Elixir adapter safety', () => {
  it('never emits raw HTML fields to the engine', () => {
    const document = randomDocument(11)
    const serialized = JSON.stringify(documentToEngineData(document))
    expect(serialized).not.toContain('dangerouslySetInnerHTML')
    expect(serialized).not.toContain('"markdown"')
    expect(serialized).not.toContain('"parent"')
  })

  it('drops engine-only fields that could inject HTML or create cycles on the way back', () => {
    const document = randomDocument(5)
    const data = engineCopy(documentToEngineData(document))
    const root = data.nodeData as unknown as Record<string, unknown>
    root.dangerouslySetInnerHTML = '<img src=x onerror=alert(1)>'
    root.markdown = true
    root.parent = { id: 'loop' }
    const back = engineDataToDocument(data, document)
    const serialized = JSON.stringify(back)
    expect(serialized).not.toContain('dangerouslySetInnerHTML')
    expect(serialized).not.toContain('onerror')
    expect(serialized).not.toContain('"parent"')
  })

  it('keeps hostile topic text as plain text (no escaping or stripping on our side)', () => {
    const topic: MindMapTopic = { id: 'x', text: '<img src=x onerror=alert(1)>', children: [] }
    const node = topicToNode(topic)
    expect(node.topic).toBe('<img src=x onerror=alert(1)>')
    expect(Object.keys(node)).not.toContain('dangerouslySetInnerHTML')
  })

  it('stores non-engine fields under metadata.bt only', () => {
    const topic: MindMapTopic = {
      id: 'x',
      text: 'x',
      children: [],
      task: { status: 'done' },
      extensions: { keep: true },
    }
    const node = topicToNode(topic)
    expect(node.metadata).toEqual({
      [BT_META_KEY]: { task: { status: 'done' }, extensions: { keep: true } },
    })
  })
})
