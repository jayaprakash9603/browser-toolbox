import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildLetXPathBundle } from '@letxpath/engine'
import {
  getCypress,
  getProtractor,
  getSeleniumJava,
  getSeleniumPython,
} from '@letxpath-upstream/panel/helpers'

import { serializeCssIdentifier } from '@/core/engines/selector-studio/escape'
import { captureSelectorSnapshot } from '@/core/engines/selector-studio/capture'
import { frameworkSnippets } from '@/core/engines/selector-studio/frameworks'
import { generateCandidates } from '@/core/engines/selector-studio/generate'
import { rankWithLetXPathDefault } from '@/core/engines/selector-studio/letxpathMerge'
import type { LocatorBy } from '@/core/engines/selector-studio/letxpathTypes'
import { applyScores } from '@/core/engines/selector-studio/score'
import {
  cypressLocator,
  protractorLocator,
  seleniumJavaLocator,
  seleniumPythonLocator,
} from '@/core/engines/selector-studio/snippetBuilders'
import type { SelectorCandidate, SelectorSnapshot } from '@/core/engines/selector-studio/types'

const FIXTURE = `
  <main>
    <form id="login-form">
      <label for="user">User name</label>
      <input id="user" name="username" type="text" data-testid="user-field" class="field primary" />
      <button type="submit" class="btn btn-primary">Sign in</button>
    </form>
  </main>
`

function byId(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) throw new Error(`missing #${id}`)
  return element
}

function byTag(tag: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(tag)
  if (!element) throw new Error(`missing <${tag}>`)
  return element
}

/** Same flow as the picker: capture the live element, then attach the LetXPath bundle. */
function snapshotFor(element: HTMLElement): SelectorSnapshot {
  const snapshot = captureSelectorSnapshot(element)
  const bundle = buildLetXPathBundle(element)
  return bundle ? { ...snapshot, letxpath: bundle } : snapshot
}

/** Candidates as the studio ranks them after analysis: generator output, LetXPath merged, default pinned. */
function candidatesFor(snapshot: SelectorSnapshot): SelectorCandidate[] {
  return rankWithLetXPathDefault(
    applyScores(generateCandidates(snapshot, 'stable'), snapshot),
    'stable',
  )
}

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

describe('framework snippets from the LetXPath pick', () => {
  it('lists Protractor and page-object snippets next to the existing frameworks', () => {
    const snapshot = snapshotFor(byId('user'))
    const frameworks = [
      ...new Set(
        frameworkSnippets(snapshot, candidatesFor(snapshot)).map((item) => item.framework),
      ),
    ]
    expect(frameworks).toEqual(
      expect.arrayContaining(['selenium', 'playwright', 'protractor', 'pom']),
    )
  })

  it('keeps every snippet key unique, so the code panel can key rows by framework, api and locator', () => {
    const snapshot = snapshotFor(byId('user'))
    const keys = frameworkSnippets(snapshot, candidatesFor(snapshot)).map(
      (item) => `${item.framework}|${item.api}|${item.locator}`,
    )
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('fills custom page-object templates, and a blank field falls back to the built-in template', () => {
    const snapshot = snapshotFor(byTag('button'))
    const snippets = frameworkSnippets(snapshot, candidatesFor(snapshot), {
      pomTemplates: { jscs: { click: 'CLICK ${vn} ${mn} ${lc}', text: '   ' } },
    })

    const click = snippets.find((item) => item.api === 'jscs.click')
    expect(click?.code.startsWith('CLICK ')).toBe(true)
    expect(click?.code).not.toMatch(/\$\{(lc|vn|mn)\}/)

    const text = snippets.find((item) => item.api === 'jscs.text')
    expect(text?.code).toContain('this.getText(')
  })
})

const BY_VALUES: LocatorBy[] = [
  'css',
  'xpath',
  'id',
  'name',
  'className',
  'tagName',
  'linkText',
  'partialLinkText',
]

/** The labels the upstream panel helpers switch on. The spelling of "Atrribute" is upstream's. */
const UPSTREAM_LABEL: Record<LocatorBy, string> = {
  css: 'CSS',
  xpath: 'XPath',
  id: 'Unique ID',
  name: 'Unique Name',
  className: 'Unique Class Atrribute',
  tagName: 'Unique TagName',
  linkText: 'Link Text',
  partialLinkText: 'Unique PartialLinkText',
}

/** Plain values only. Upstream interpolates raw, so quotes and backslashes are covered by the escaping test below. */
const SAMPLES: Record<LocatorBy, string> = {
  css: 'button.btn-primary',
  xpath: '//form/button[1]',
  id: 'user',
  name: 'username',
  className: 'btn-primary',
  tagName: 'button',
  linkText: 'Sign in',
  partialLinkText: 'Sign',
}

describe('snippet builders match the upstream panel helpers for plain values', () => {
  it.each(BY_VALUES)('Selenium Java for %s', (by) => {
    expect(seleniumJavaLocator(by, SAMPLES[by])).toBe(
      getSeleniumJava(UPSTREAM_LABEL[by], SAMPLES[by]),
    )
  })

  it.each(BY_VALUES)('Selenium Python for %s', (by) => {
    expect(seleniumPythonLocator(by, SAMPLES[by])).toBe(
      getSeleniumPython(UPSTREAM_LABEL[by], SAMPLES[by]),
    )
  })

  it.each(BY_VALUES)('Protractor for %s', (by) => {
    expect(protractorLocator(by, SAMPLES[by])).toBe(getProtractor(UPSTREAM_LABEL[by], SAMPLES[by]))
  })

  it.each(BY_VALUES.filter((by) => by !== 'name'))('Cypress for %s', (by) => {
    expect(cypressLocator(by, SAMPLES[by])).toBe(getCypress(UPSTREAM_LABEL[by], SAMPLES[by]))
  })

  it('quotes a name attribute with escaped double quotes, where upstream uses single quotes', () => {
    // Same selector, different quote style. The double-quoted form is the one the JSON literal helper produces.
    expect(cypressLocator('name', 'username')).toBe('cy.get("[name=\\"username\\"]")')
  })
})

describe('escaping differs from upstream on purpose', () => {
  it('escapes quotes in an XPath, where the raw upstream interpolation would produce broken Java', () => {
    expect(seleniumJavaLocator('xpath', '//a[@title="Save"]')).toBe(
      'driver.findElement(By.xpath("//a[@title=\\"Save\\"]"))',
    )
  })
})
