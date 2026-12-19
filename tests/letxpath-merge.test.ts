import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildLetXPathBundle } from '@letxpath/engine'
import { serializeCssIdentifier } from '@/core/engines/selector-studio/escape'
import { captureSelectorSnapshot } from '@/core/engines/selector-studio/capture'
import { generateCandidates } from '@/core/engines/selector-studio/generate'
import {
  isLetXPathPriorityPick,
  letxpathMerge,
  pinLetXPathDefault,
  rankWithLetXPathDefault,
} from '@/core/engines/selector-studio/letxpathMerge'
import { DEFAULT_ATTRIBUTE_PRIORITY } from '@/core/engines/selector-studio/letxpathTypes'
import { applyScores } from '@/core/engines/selector-studio/score'
import { RANK_MODES, type SelectorCandidate, type SelectorSnapshot } from '@/core/engines/selector-studio/types'

const FIXTURE = `
  <main>
    <form id="login-form">
      <label for="user">User name</label>
      <input id="user" name="username" type="text" data-testid="user-field" class="field primary" />
      <button type="submit" class="btn btn-primary">Sign in</button>
    </form>
    <table id="ledger">
      <tbody>
        <tr><th>Item</th><th>Amount</th></tr>
        <tr><td id="cell">Rent</td><td>1200</td></tr>
      </tbody>
    </table>
  </main>
`

function byId(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) throw new Error(`missing #${id}`)
  return element
}

/** Same flow as the picker: capture the live element, then attach the LetXPath bundle. */
function snapshotFor(element: HTMLElement): SelectorSnapshot {
  const snapshot = captureSelectorSnapshot(element)
  const bundle = buildLetXPathBundle(element)
  return bundle ? { ...snapshot, letxpath: bundle } : snapshot
}

function withoutBundle(snapshot: SelectorSnapshot): SelectorSnapshot {
  const bare = { ...snapshot }
  delete bare.letxpath
  return bare
}

function candidate(partial: Partial<SelectorCandidate> & Pick<SelectorCandidate, 'expression'>): SelectorCandidate {
  return {
    id: `test:${partial.kind ?? 'css'}:${partial.expression}`,
    kind: 'css',
    strategy: 'letxpath-priority',
    context: 'browser',
    uniqueness: 'unique',
    matchCount: 1,
    intendedMatched: true,
    syntaxValid: true,
    score: 50,
    reasons: [],
    warnings: [],
    ...partial,
  }
}

const PRIORITY_META = (attribute: string, priorityRank: number): SelectorCandidate['letxpath'] => ({
  family: 'attribute',
  attribute,
  priorityRank,
})

beforeAll(() => {
  // jsdom has no CSS namespace. Browsers always provide CSS.escape, and upstream helpers call it directly.
  const host = globalThis as unknown as { CSS?: { escape?: (value: string) => string } }
  if (typeof host.CSS?.escape !== 'function') {
    host.CSS = { ...(host.CSS ?? {}), escape: serializeCssIdentifier }
  }
})

beforeEach(() => {
  document.body.innerHTML = FIXTURE
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('letxpathMerge: generator candidates stay, LetXPath adds to them', () => {
  it('keeps every generator candidate and never repeats a kind and expression', () => {
    const snapshot = snapshotFor(byId('user'))
    const generatorOnly = generateCandidates(withoutBundle(snapshot), 'stable').filter((item) => !item.evaluateAs)
    const merged = generateCandidates(snapshot, 'stable')

    for (const item of generatorOnly) {
      expect(merged.some((other) => other.kind === item.kind && other.expression === item.expression)).toBe(true)
    }
    const keys = merged.map((item) => `${item.kind}\u0000${item.expression}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('annotates an existing candidate that LetXPath also produced and keeps its strategy', () => {
    const merged = generateCandidates(snapshotFor(byId('user')), 'stable')
    const testIdCss = merged.find((item) => item.kind === 'css' && item.expression === 'input[data-testid="user-field"]')

    expect(testIdCss?.strategy).toBe('test-attribute')
    expect(testIdCss?.letxpath).toEqual({ family: 'attribute', attribute: 'data-testid', priorityRank: 1 })
    expect(testIdCss?.reasons).toContain('LetXPath data-testid (priority 1)')
  })

  it('adds new LetXPath strategies for label and axes locators the generator does not produce', () => {
    const strategies = new Set(generateCandidates(snapshotFor(byId('user')), 'stable').map((item) => item.strategy))

    expect(strategies.has('letxpath-label')).toBe(true)
    expect(strategies.has('letxpath-axes')).toBe(true)
  })

  it('shows table, axes and text locators for a table cell under their own strategies', () => {
    const merged = generateCandidates(snapshotFor(byId('cell')), 'stable')
    const strategies = new Set(merged.map((item) => item.strategy))

    expect(strategies.has('letxpath-table')).toBe(true)
    expect(strategies.has('letxpath-axes')).toBe(true)
    expect(strategies.has('letxpath-text')).toBe(true)
  })

  it('drops LetXPath axes candidates when axes are hidden, and keeps table candidates', () => {
    const merged = generateCandidates(snapshotFor(byId('cell')), 'stable', { includeAxes: false })

    expect(merged.some((item) => item.strategy === 'letxpath-axes')).toBe(false)
    expect(merged.some((item) => item.strategy === 'letxpath-table')).toBe(true)
  })

  it('is a no-op without a bundle (legacy and devtools captures)', () => {
    const existing = generateCandidates(withoutBundle(snapshotFor(byId('user'))), 'stable')
    const bare = withoutBundle(snapshotFor(byId('user')))

    expect(letxpathMerge(existing, bare)).toBe(existing)
    expect(existing.every((item) => item.letxpath === undefined)).toBe(true)
    expect(existing.some((item) => item.strategy.startsWith('letxpath'))).toBe(false)
  })
})

describe('letxpathMerge: default pick', () => {
  it('puts the unique top-priority attribute locator first', () => {
    const merged = generateCandidates(snapshotFor(byId('user')), 'stable')

    expect(isLetXPathPriorityPick(merged[0])).toBe(true)
    expect(merged[0].letxpath?.attribute).toBe('data-testid')
    expect(merged[0].expression).toBe('input[data-testid="user-field"]')
  })

  it('keeps the default at index 0 through every rank mode and a re-score', () => {
    const snapshot = snapshotFor(byId('user'))
    const first = generateCandidates(snapshot, 'stable')[0]

    for (const mode of RANK_MODES) {
      const reranked = rankWithLetXPathDefault(applyScores(generateCandidates(snapshot, 'stable'), snapshot), mode)
      expect(reranked[0].expression).toBe(first.expression)
    }
  })

  it('lets attributePriority change the default without re-picking the element', () => {
    const snapshot = snapshotFor(byId('user'))
    const merged = generateCandidates(snapshot, 'stable', { attributePriority: ['name', 'data-testid', 'id', 'class'] })

    expect(merged[0].letxpath?.attribute).toBe('name')
    expect(merged[0].expression).toBe('input[name="username"]')
  })

  it('ranks attributes outside the priority list after the listed ones', () => {
    const merged = generateCandidates(snapshotFor(byId('user')), 'stable', { attributePriority: ['class'] })

    expect(merged[0].letxpath?.attribute).toBe('class')
    expect(merged[0].expression).toBe('input.field.primary')
  })

  it('falls back to the default priority list when given an empty one', () => {
    const snapshot = snapshotFor(byId('user'))
    const empty = generateCandidates(snapshot, 'stable', { attributePriority: [] })
    const implicit = generateCandidates(snapshot, 'stable')

    expect(empty[0].expression).toBe(implicit[0].expression)
    expect(DEFAULT_ATTRIBUTE_PRIORITY).toEqual(['data-testid', 'id', 'name', 'class'])
  })

  it('never picks a utility copy, even one that sorts first', () => {
    const original = candidate({ expression: '#user', letxpath: PRIORITY_META('id', 2) })
    const utility = candidate({
      expression: 'a',
      letxpath: PRIORITY_META('id', 2),
      evaluateAs: { kind: 'css', expression: '#user' },
    })

    expect(pinLetXPathDefault([utility, original])[0]).toBe(original)
    expect(pinLetXPathDefault([utility])[0]).toBe(utility)
    expect(isLetXPathPriorityPick(utility)).toBe(false)
  })

  it('only pins a unique match of the picked element', () => {
    const multiple = candidate({ expression: '.field', uniqueness: 'multiple', letxpath: PRIORITY_META('class', 4) })
    const other = candidate({ expression: '#other', intendedMatched: false, letxpath: PRIORITY_META('id', 2) })
    const regular = candidate({ expression: 'button', letxpath: undefined, strategy: 'structural' })

    expect(isLetXPathPriorityPick(multiple)).toBe(false)
    expect(isLetXPathPriorityPick(other)).toBe(false)
    expect(isLetXPathPriorityPick(regular)).toBe(false)
    expect(pinLetXPathDefault([multiple, other, regular])).toEqual([multiple, other, regular])
  })

  it('prefers CSS over XPath at the same priority, then the shorter expression', () => {
    const xpath = candidate({ kind: 'xpath', expression: "//*[@id='user']", letxpath: PRIORITY_META('id', 2) })
    const css = candidate({ kind: 'css', expression: '#user', letxpath: PRIORITY_META('id', 2) })
    const longer = candidate({ kind: 'css', expression: 'form #user', letxpath: PRIORITY_META('id', 2) })

    expect(pinLetXPathDefault([xpath, css])[0]).toBe(css)
    expect(pinLetXPathDefault([longer, css])[0]).toBe(css)
  })

  it('returns an empty list unchanged', () => {
    expect(rankWithLetXPathDefault([], 'stable')).toEqual([])
  })
})

describe('letxpathMerge: utility candidates from LetXPath rows', () => {
  it('copies LetXPath provenance onto utilities, which the default pick then ignores', () => {
    const merged = generateCandidates(snapshotFor(byId('user')), 'stable')
    const utilities = merged.filter((item) => item.evaluateAs != null && item.letxpath)

    expect(utilities.length).toBeGreaterThan(0)
    expect(utilities.every((item) => !isLetXPathPriorityPick(item))).toBe(true)
  })
})
