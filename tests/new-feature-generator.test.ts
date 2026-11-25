import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const SCRIPT = join(ROOT, 'scripts/new-feature.mjs')

let root = ''

function copy(path: string) {
  cpSync(join(ROOT, path), join(root, path), {
    recursive: true,
    filter: (source) => !source.includes('__pycache__'),
  })
}

function generate(...args: string[]): string {
  return execFileSync(process.execPath, [SCRIPT, ...args, '--root', root, '--no-format'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8')
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'new-feature-'))
  copy('server/app/modules/example')
  copy('server/tests/modules/example')
  copy('server/config/settings.yaml')
  copy('src/core/registry/categories.ts')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('scripts/new-feature', () => {
  it('scaffolds a dormant backend module and a backend-gated extension tool', () => {
    generate('interview_prep', '--name', 'Interview Prep')

    const plugin = read('server/app/modules/interview_prep/plugin.py')
    expect(plugin).toContain('id="interview_prep"')
    expect(plugin).toContain('name="Interview Prep"')
    expect(plugin).toContain('api_prefix="interview-prep"')
    expect(plugin).toContain('table_prefix="ip_"')
    expect(plugin).toContain('class InterviewPrepModule(Module)')

    const generatedPython = [
      'server/app/modules/interview_prep/__init__.py',
      'server/app/modules/interview_prep/api.py',
      'server/app/modules/interview_prep/adapters/inbound/http.py',
      'server/app/modules/interview_prep/adapters/outbound/memory.py',
      'server/tests/modules/interview_prep/test_interview_prep_module.py',
    ]
    for (const path of generatedPython) expect(read(path)).not.toMatch(/example/i)
    expect(read('server/tests/modules/interview_prep/test_interview_prep_module.py')).toContain(
      '"/api/v1/interview-prep/notes"',
    )

    expect(read('server/config/settings.yaml')).toMatch(/ {2}interview_prep:\n {4}enabled: false\n/)

    const contribution = read('src/features/interview_prep/contribution.ts')
    expect(contribution).toContain("requires: { backend: true, auth: 'authenticated', featureFlag: 'interview_prep' }")
    expect(contribution).toContain("import.meta.env.VITE_FEATURE_INTERVIEW_PREP === 'false'")
    expect(contribution).toContain("loader: () => import('./Tool')")
    expect(read('src/features/interview_prep/Tool.tsx')).toContain('toolRegistry.getRegistered(TOOL_ID)')
  })

  it('refuses to overwrite and writes nothing on a dry run', () => {
    const output = generate('salary_bands', '--dry-run')
    expect(output).toContain('would write server/app/modules/salary_bands/plugin.py')
    expect(existsSync(join(root, 'server/app/modules/salary_bands'))).toBe(false)
    expect(read('server/config/settings.yaml')).not.toContain('salary_bands')

    generate('salary_bands', '--backend-only')
    expect(existsSync(join(root, 'src/features/salary_bands'))).toBe(false)
    expect(() => generate('salary_bands', '--backend-only')).toThrow(/already exists/)
  })

  it('validates ids, prefixes and categories', () => {
    expect(() => generate('Bad-Id')).toThrow(/snake_case/)
    expect(() => generate('example')).toThrow(/template/)
    expect(() => generate('valid_name', '--prefix', 'JA')).toThrow(/table prefix/)
    expect(() => generate('valid_name', '--category', 'nope')).toThrow(/unknown category/)
  })
})
