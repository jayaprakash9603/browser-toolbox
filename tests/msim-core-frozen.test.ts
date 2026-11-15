import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('frozen mobile-simulator core', () => {
  it('keeps vendor src and frames identical to the last msim:sync hash', () => {
    const result = spawnSync(process.execPath, ['scripts/assert-msim-core-frozen.mjs'], {
      cwd: root,
      encoding: 'utf8',
    })
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0)
  })
})
