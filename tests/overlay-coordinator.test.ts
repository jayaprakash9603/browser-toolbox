import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  activeOverlayOwner,
  claimOverlayOwner,
  releaseOverlayOwner,
  resetOverlayOwnerForTests,
} from '@/chrome/content/overlay/overlayCoordinator'

describe('overlay coordinator', () => {
  afterEach(() => resetOverlayOwnerForTests())

  it('keeps only one mutually exclusive picker owner active', () => {
    const firstDispose = vi.fn()
    claimOverlayOwner('element-picker', firstDispose)
    const secondDispose = vi.fn()

    claimOverlayOwner('scraper-picker', secondDispose)

    expect(firstDispose).toHaveBeenCalledTimes(1)
    expect(activeOverlayOwner()).toBe('scraper-picker')
  })

  it('does not clear a replacement owner when an old owner releases', () => {
    claimOverlayOwner('element-picker', vi.fn())
    claimOverlayOwner('scraper-picker', vi.fn())

    releaseOverlayOwner('element-picker')

    expect(activeOverlayOwner()).toBe('scraper-picker')
  })
})
