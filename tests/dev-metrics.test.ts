import { afterEach, describe, expect, it } from 'vitest'

import {
  clearPerformanceMetrics,
  estimatePayloadBytes,
  readPerformanceMetrics,
  recordPerformanceMetric,
} from '@/core/performance/devMetrics'

const target = globalThis as typeof globalThis & { __TBX_PERF_DEBUG__?: boolean }

describe('development performance metrics', () => {
  afterEach(() => {
    target.__TBX_PERF_DEBUG__ = false
    clearPerformanceMetrics()
  })

  it('does not retain metrics unless explicitly enabled', () => {
    recordPerformanceMetric('ignored')
    expect(readPerformanceMetrics()).toHaveLength(0)
  })

  it('records bounded debug metrics and estimates payload bytes', () => {
    target.__TBX_PERF_DEBUG__ = true
    recordPerformanceMetric('message', { type: 'PING' })

    expect(readPerformanceMetrics()[0]).toMatchObject({ name: 'message', type: 'PING' })
    expect(estimatePayloadBytes({ hello: 'world' })).toBeGreaterThan(0)
  })
})
