import { assertVendorFrozen } from './mind-elixir-core.mjs'

try {
  assertVendorFrozen()
  console.log('[mindelixir:frozen] vendor/mind-elixir matches vendor/mind-elixir.lock.json')
} catch (error) {
  console.error(`[mindelixir:frozen] ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
