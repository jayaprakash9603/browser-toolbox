import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { STORAGE_KEYS } from '@/core/constants'
import { safeStartup } from '@/chrome/background/safeInit'

async function loadStorageInit() {
  vi.resetModules()
  const { initStorage } = await import('@/core/storage')
  return initStorage
}

describe('initStorage', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shares one in-flight version check between concurrent callers', async () => {
    const initStorage = await loadStorageInit()
    const getSpy = vi.spyOn(chrome.storage.local, 'get')
    await Promise.all([initStorage(), initStorage(), initStorage()])
    const metaReads = getSpy.mock.calls.filter(([key]) => key === STORAGE_KEYS.meta)
    expect(metaReads).toHaveLength(1)
  })

  it('retries after a failed version check', async () => {
    const initStorage = await loadStorageInit()
    const getSpy = vi.spyOn(chrome.storage.local, 'get')
    getSpy.mockRejectedValueOnce(new Error('quota exceeded'))
    await expect(initStorage()).rejects.toThrow('quota exceeded')
    await expect(initStorage()).resolves.toBeUndefined()
  })
})

describe('safeStartup', () => {
  it('reports async startup failures as errors without throwing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    safeStartup('initStorage', () => Promise.reject(new Error('storage down')))
    await vi.waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })
})
