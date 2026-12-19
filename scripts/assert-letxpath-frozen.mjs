import { assertVendorFrozen } from './letxpath-core.mjs'

try {
  assertVendorFrozen()
  console.log('[letxpath:frozen] vendor/letxpath matches the lock hash')
} catch (error) {
  console.error(`[letxpath:frozen] ${error.message}`)
  process.exit(1)
}
