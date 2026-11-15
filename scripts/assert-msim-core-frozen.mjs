import { assertVendorFrozen } from './msim-core.mjs'

try {
  assertVendorFrozen()
  console.log('[msim:frozen] vendor/mobile-simulator/src and public/frames match the lock hash')
} catch (error) {
  console.error(`[msim:frozen] ${error.message}`)
  process.exit(1)
}
