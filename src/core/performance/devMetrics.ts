export type PerformanceMetric = {
  name: string
  at: number
  [key: string]: string | number | boolean | null | undefined
}

type MetricsGlobal = typeof globalThis & {
  __TBX_PERF_DEBUG__?: boolean
  __TBX_PERF_METRICS__?: PerformanceMetric[]
}

const metricsGlobal = globalThis as MetricsGlobal
const MAX_METRICS = 200

export function performanceMetricsEnabled(): boolean {
  return Boolean(metricsGlobal.__TBX_PERF_DEBUG__)
}

export function recordPerformanceMetric(
  name: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
): void {
  if (!performanceMetricsEnabled()) return
  const metrics = (metricsGlobal.__TBX_PERF_METRICS__ ??= [])
  metrics.push({ name, at: performance.now(), ...fields })
  if (metrics.length > MAX_METRICS) metrics.splice(0, metrics.length - MAX_METRICS)
}

export function estimatePayloadBytes(value: unknown): number | undefined {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength
  } catch {
    return undefined
  }
}

export function readPerformanceMetrics(): readonly PerformanceMetric[] {
  return metricsGlobal.__TBX_PERF_METRICS__ ?? []
}

export function clearPerformanceMetrics(): void {
  metricsGlobal.__TBX_PERF_METRICS__ = []
}
