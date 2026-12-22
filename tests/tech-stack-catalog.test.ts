import { describe, expect, it } from 'vitest'

import inventory from '@/core/engines/techStack/catalog/inventory.json'
import { CATALOG_RULES } from '@/core/engines/techStack/catalog'
import { TECH_CATEGORIES } from '@/core/engines/techStack/categories'
import { detectTechnologies } from '@/core/engines/techStack/detect'
import type { PageSignals } from '@/core/engines/techStack/types'

import advertisingFixtures from './fixtures/techStack/shards/advertising.fixtures.json'

const categories = new Set(TECH_CATEGORIES.map((entry) => entry.id))

function baseSignals(partial: Partial<PageSignals>): PageSignals {
  return {
    url: 'https://example.com/',
    scripts: [],
    resources: [],
    inlineScripts: '',
    meta: {},
    headers: {},
    cookies: [],
    jsValues: {},
    domMatches: [],
    html: '',
    xhrHosts: [],
    htmlComments: '',
    ...partial,
  }
}

describe('tech stack catalog', () => {
  it('covers the full inventory catalogue', () => {
    expect(CATALOG_RULES.length).toBeGreaterThanOrEqual(7000)
    expect(inventory.count).toBe(7412)
  })

  it('has unique names and known categories', () => {
    const names = CATALOG_RULES.map((rule) => rule.name)
    expect(new Set(names).size).toBe(names.length)
    for (const rule of CATALOG_RULES) {
      expect(categories.has(rule.category), rule.name).toBe(true)
    }
  })

  it('matches inventory coverage gates', () => {
    const rows = inventory.rows
    const pending = rows.filter((row) => row.status === 'pending').length
    const unsupported = rows.filter((row) => row.status === 'unsupported').length
    const authored = rows.filter((row) => row.status === 'authored').length
    expect(pending).toBe(0)
    expect(unsupported).toBeGreaterThanOrEqual(50)
    expect(authored).toBeGreaterThanOrEqual(7300)
  })

  it('finishes detection within budget on a large html fixture', () => {
    const blob = `<html>${'x'.repeat(200_000)}</html>`
    const signals = baseSignals({ html: blob, scripts: ['https://cdn.example.com/app.js'] })
    detectTechnologies(signals)
    const started = performance.now()
    detectTechnologies(signals)
    expect(performance.now() - started).toBeLessThan(1200)
  })

  it('ships paired fixtures for each catalog shard', () => {
    expect(advertisingFixtures.count).toBeGreaterThan(200)
    expect(advertisingFixtures.fixtures[0]?.positive).toBeTruthy()
    expect(advertisingFixtures.fixtures[0]?.negative).toBeTruthy()
    for (const fixture of advertisingFixtures.fixtures) {
      detectTechnologies(baseSignals(fixture.negative as unknown as Partial<PageSignals>))
    }
  })
})