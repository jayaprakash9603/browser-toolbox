import { describe, expect, it } from 'vitest'

import { documentSchema } from '@/core/mindmap/schema'

const base = {
  format: 'browser-toolbox-mindmap',
  schemaVersion: 1,
  root: { id: 'root', text: 'Plan' },
}

function withRoot(root: Record<string, unknown>) {
  return documentSchema.safeParse({ ...base, root: { id: 'root', text: 'Plan', ...root } })
}

describe('documentSchema', () => {
  it('accepts a minimal document', () => {
    expect(documentSchema.safeParse(base).success).toBe(true)
  })

  it('accepts PNG data-URI images and asset references', () => {
    expect(withRoot({ image: { src: 'data:image/png;base64,iVBORw0KGgo=' } }).success).toBe(true)
    expect(withRoot({ image: { src: `asset:${'a'.repeat(64)}` } }).success).toBe(true)
  })

  it('rejects remote image URLs', () => {
    const result = withRoot({ image: { src: 'https://example.com/a.png' } })
    expect(result.success).toBe(false)
  })

  it('rejects SVG data URIs', () => {
    const result = withRoot({ image: { src: 'data:image/svg+xml;base64,PHN2Zz4=' } })
    expect(result.success).toBe(false)
  })

  it('rejects impossible due dates', () => {
    expect(withRoot({ task: { status: 'todo', due: '2026-02-30' } }).success).toBe(false)
    expect(withRoot({ task: { status: 'todo', due: '2026-12-31' } }).success).toBe(true)
  })

  it('rejects unknown icon ids', () => {
    expect(withRoot({ icons: ['rocket'] }).success).toBe(true)
    expect(withRoot({ icons: ['🚀'] }).success).toBe(false)
  })

  it('bounds task progress to 0–100', () => {
    expect(withRoot({ task: { status: 'doing', progress: 101 } }).success).toBe(false)
    expect(withRoot({ task: { status: 'doing', progress: 40 } }).success).toBe(true)
  })

  it('requires exactly one of url or topic on links', () => {
    expect(withRoot({ link: {} }).success).toBe(false)
    expect(withRoot({ link: { url: 'https://a.test', topic: 'x' } }).success).toBe(false)
    expect(withRoot({ link: { url: 'https://a.test' } }).success).toBe(true)
  })

  it('rejects non-http schemes in links', () => {
    expect(withRoot({ link: { url: 'javascript:alert(1)' } }).success).toBe(false)
    expect(withRoot({ link: { url: 'file:///etc/passwd' } }).success).toBe(false)
  })

  it('accepts only hex colors in styles', () => {
    expect(withRoot({ style: { fill: '#ffaa00' } }).success).toBe(true)
    expect(withRoot({ style: { fill: 'red' } }).success).toBe(false)
  })

  it('keeps unknown keys through the loose object schema', () => {
    const result = withRoot({ mystery: true })
    expect(result.success).toBe(true)
    if (result.success) expect((result.data.root as Record<string, unknown>).mystery).toBe(true)
  })
})
