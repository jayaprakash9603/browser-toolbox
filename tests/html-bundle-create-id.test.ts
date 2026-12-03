import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHtmlBundleId } from '@/core/htmlBundleJob/createId'

describe('createHtmlBundleId', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses randomUUID when available', () => {
    const randomUUID = vi.fn(() => '11111111-2222-3333-4444-555555555555')
    vi.stubGlobal('crypto', { randomUUID })
    expect(createHtmlBundleId()).toBe('11111111-2222-3333-4444-555555555555')
    expect(randomUUID).toHaveBeenCalledOnce()
  })

  it('falls back when randomUUID is missing', () => {
    vi.stubGlobal('crypto', {})
    const id = createHtmlBundleId()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  })
})
