import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('frozen LetXPath vendor', () => {
  it('keeps vendor/letxpath identical to the last letxpath:sync hash', () => {
    const result = spawnSync(process.execPath, ['scripts/assert-letxpath-frozen.mjs'], {
      cwd: root,
      encoding: 'utf8',
    })
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0)
  })
})
