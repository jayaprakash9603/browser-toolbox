import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  consumeOneUseException,
  dropExceptionsForTab,
  grantOneUseException,
  ONE_USE_EXCEPTION_TTL_MS,
} from '@/chrome/background/protection/oneUseExceptions'

function installChromeMock() {
  const store: Record<string, unknown> = {}
  const removed: number[][] = []
  const mock = {
    storage: {
      session: {
        get: vi.fn(async (key: string) => ({ [key]: store[key] })),
        set: vi.fn(async (items: Record<string, unknown>) => {
          Object.assign(store, items)
        }),
      },
    },
    declarativeNetRequest: {
      updateSessionRules: vi.fn(async (change: { removeRuleIds?: number[] }) => {
        removed.push(change.removeRuleIds ?? [])
      }),
    },
  }
  vi.stubGlobal('chrome', mock)
  return { removed }
}

describe('one-use protection exceptions', () => {
  let removed: number[][]

  beforeEach(() => {
    ;({ removed } = installChromeMock())
  })

  it('lets exactly one navigation to the same origin through within the TTL', async () => {
    const now = 1_000_000
    expect(await grantOneUseException(7, 'https://pay.example/checkout?x=1', now)).toBe(true)
    expect(await consumeOneUseException(7, 'https://pay.example/other', now + 1)).toBe(true)
    expect(await consumeOneUseException(7, 'https://pay.example/checkout', now + 2)).toBe(false)
  })

  it('does not match another tab or another origin', async () => {
    const now = 1_000_000
    await grantOneUseException(7, 'https://pay.example/', now)
    expect(await consumeOneUseException(8, 'https://pay.example/', now)).toBe(false)
    expect(await consumeOneUseException(7, 'https://evil.example/', now)).toBe(false)
    expect(await consumeOneUseException(7, 'https://pay.example.evil/', now)).toBe(false)
  })

  it('expires after the TTL', async () => {
    const now = 1_000_000
    await grantOneUseException(7, 'https://pay.example/', now)
    expect(await consumeOneUseException(7, 'https://pay.example/', now + ONE_USE_EXCEPTION_TTL_MS)).toBe(false)
  })

  it('refuses non-web URLs', async () => {
    expect(await grantOneUseException(7, 'javascript:alert(1)', 1)).toBe(false)
    expect(await grantOneUseException(7, 'chrome-extension://abc/blocked.html', 1)).toBe(false)
  })

  it('releases the proceed rule when the exception is consumed or its tab closes', async () => {
    const now = 1_000_000
    await grantOneUseException(7, 'https://pay.example/', now)
    await consumeOneUseException(7, 'https://pay.example/', now + 1)
    expect(removed.length).toBe(1)
    await grantOneUseException(9, 'https://pay.example/', now)
    await dropExceptionsForTab(9)
    expect(removed.length).toBe(2)
  })
})
