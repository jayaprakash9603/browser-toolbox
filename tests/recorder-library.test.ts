import { describe, expect, it } from 'vitest'

import { filterRecordings, searchRecordings, sortRecordings } from '@/core/recorder/library'
import type { RecordingFolder, RecordingMeta } from '@/core/recorder/types'

function rec(partial: Partial<RecordingMeta> & Pick<RecordingMeta, 'id' | 'name'>): RecordingMeta {
  return {
    mimeType: 'video/webm',
    source: 'tab',
    createdAt: 1,
    durationMs: 1000,
    size: 100,
    ...partial,
  }
}

describe('recording library query', () => {
  const folders: RecordingFolder[] = [{ id: 'f1', name: 'Demos', createdAt: 1 }]
  const items = [
    rec({ id: 'a', name: 'Alpha tab', createdAt: 3, durationMs: 5000, size: 50, tags: ['sales'] }),
    rec({ id: 'b', name: 'Beta screen', createdAt: 1, durationMs: 1000, size: 200, watchLater: true, folderId: 'f1' }),
    rec({ id: 'c', name: 'Gamma', createdAt: 2, durationMs: 9000, size: 10, description: 'needs audit' }),
  ]

  it('searches title, tags, description and folder name', () => {
    expect(searchRecordings(items, folders, 'alpha').map((item) => item.id)).toEqual(['a'])
    expect(searchRecordings(items, folders, 'sales').map((item) => item.id)).toEqual(['a'])
    expect(searchRecordings(items, folders, 'audit').map((item) => item.id)).toEqual(['c'])
    expect(searchRecordings(items, folders, 'demos').map((item) => item.id)).toEqual(['b'])
  })

  it('filters watch later and folder membership', () => {
    expect(filterRecordings(items, 'watchLater', null).map((item) => item.id)).toEqual(['b'])
    expect(filterRecordings(items, 'all', 'f1').map((item) => item.id)).toEqual(['b'])
    expect(filterRecordings(items, 'mine', null)).toHaveLength(3)
  })

  it('sorts by newest, name and size', () => {
    expect(sortRecordings(items, 'newest').map((item) => item.id)).toEqual(['a', 'c', 'b'])
    expect(sortRecordings(items, 'name-asc').map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(sortRecordings(items, 'largest').map((item) => item.id)).toEqual(['b', 'a', 'c'])
  })
})
