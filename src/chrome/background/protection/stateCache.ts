import { getProtectionState, type ProtectionState } from '@/core/protection'

let cachedState: ProtectionState | null = null
let loading: Promise<ProtectionState> | null = null
let generation = 0

/** Returns the last validated state without waking storage for every navigation. */
export function getCachedProtectionState(): ProtectionState | null {
  return cachedState
}

/** Loads once after a worker restart, then serves the disposable worker-local snapshot. */
export function loadProtectionState(): Promise<ProtectionState> {
  if (cachedState) return Promise.resolve(cachedState)
  if (loading) return loading

  const requestGeneration = generation
  loading = getProtectionState()
    .then((state) => {
      if (requestGeneration === generation) cachedState = state
      return state
    })
    .finally(() => {
      loading = null
    })
  return loading
}

/** Invalidates before storage writes become visible to navigation handlers. */
export function invalidateProtectionState(): void {
  generation += 1
  cachedState = null
}

export function primeProtectionState(state: ProtectionState): void {
  generation += 1
  cachedState = state
}
