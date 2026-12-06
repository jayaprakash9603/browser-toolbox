import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  invalidateProtectionState,
  loadProtectionState,
} from '@/chrome/background/protection/stateCache'
import { resetChromeMockStorage } from './setup'

describe('protection navigation state cache', () => {
  beforeEach(() => {
    resetChromeMockStorage()
    invalidateProtectionState()
    vi.mocked(chrome.storage.local.get).mockClear()
  })

  it('reads storage once and reuses the validated state until invalidated', async () => {
    await chrome.storage.local.set({ protection: { enabled: true, trusted: ['example.com'] } })

    const first = await loadProtectionState()
    const second = await loadProtectionState()

    expect(first.enabled).toBe(true)
    expect(second).toBe(first)
    expect(chrome.storage.local.get).toHaveBeenCalledTimes(1)

    invalidateProtectionState()
    const third = await loadProtectionState()
    expect(third).not.toBe(first)
    expect(chrome.storage.local.get).toHaveBeenCalledTimes(2)
  })
})
