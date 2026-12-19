import { describe, expect, it } from 'vitest'

import {
  DISPLAY_CANDIDATE_LIMIT,
  pickDisplayCandidates,
} from '@/core/engines/selector-studio/display'
import type { SelectorCandidate } from '@/core/engines/selector-studio/types'

function candidate(overrides: Partial<SelectorCandidate> & { expression: string }): SelectorCandidate {
  return {
    id: overrides.expression,
    kind: 'xpath',
    strategy: 'relative',
    context: 'browser',
    uniqueness: 'unique',
    matchCount: 1,
    intendedMatched: true,
    syntaxValid: true,
    score: 50,
    reasons: [],
    warnings: [],
    ...overrides,
  }
}

describe('pickDisplayCandidates', () => {
  it('keeps at most the display limit', () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      candidate({ expression: `//a${index}`, strategy: `strategy-${index}` as SelectorCandidate['strategy'] }),
    )
    expect(pickDisplayCandidates(many)).toHaveLength(DISPLAY_CANDIDATE_LIMIT)
  })

  it('ranks unique, stable selectors above positional and absolute ones', () => {
    const picked = pickDisplayCandidates([
      candidate({ expression: '/html/body/div[1]/main/ul/li[2]', strategy: 'structural', score: 70 }),
      candidate({ expression: '//li[contains(., "Loans")]', strategy: 'text', score: 40 }),
      candidate({ expression: '//li[@id="calc"]', strategy: 'id', score: 55 }),
    ])
    expect(picked[0].expression).toBe('//li[@id="calc"]')
    expect(picked.at(-1)?.expression).toBe('/html/body/div[1]/main/ul/li[2]')
  })

  it('limits each strategy so the list shows a mix', () => {
    const picked = pickDisplayCandidates(
      Array.from({ length: 6 }, (_, index) =>
        candidate({ expression: `//nav//li[${index + 1}]`, strategy: 'relative', score: 90 - index }),
      ),
    )
    expect(picked.filter((item) => item.strategy === 'relative')).toHaveLength(2)
  })

  it('shows one row per underlying locator even when wrapper forms exist', () => {
    const base = candidate({ expression: '//li[@id="calc"]', strategy: 'id', score: 60 })
    const wrapped = candidate({
      ...base,
      id: 'utility:index:xpath:base',
      expression: '(//li[@id="calc"])[1]',
      evaluateAs: { kind: 'xpath', expression: '//li[@id="calc"]' },
      reasons: ['index XPath'],
      score: 54,
    })
    const other = candidate({ expression: '//nav//a[@href="/loans"]', strategy: 'attribute', score: 50 })
    const picked = pickDisplayCandidates([base, wrapped, other])
    expect(picked.map((item) => item.id)).toEqual([base.id, other.id])
  })

  it('drops duplicate expressions and invalid selectors', () => {
    const picked = pickDisplayCandidates([
      candidate({ expression: '//li[@id="a"]', strategy: 'id', score: 80 }),
      candidate({ expression: '//li[@id="a"]', strategy: 'attribute', score: 79 }),
      candidate({ expression: '//li[@@', strategy: 'text', syntaxValid: false, score: 99 }),
    ])
    expect(picked.map((item) => item.expression)).toEqual(['//li[@id="a"]'])
  })
})
