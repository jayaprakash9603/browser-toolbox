import { assertVendorFrozen, readLock, vendorSrcHash } from '../scripts/msim-core.mjs'

describe('frozen mobile-simulator core', () => {
  it('keeps vendor src identical to the last msim:sync hash', () => {
    expect(readLock().srcHash).toBe(vendorSrcHash())
    expect(() => assertVendorFrozen()).not.toThrow()
  })
})
