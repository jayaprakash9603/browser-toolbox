import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildLetXPathBundle } from '@letxpath/engine'
import { countPlaywrightMatches } from '@letxpath/playwrightMatch'
import { state } from '@letxpath-upstream/app/src/state'
import { serializeCssIdentifier } from '@/core/engines/selector-studio/escape'
import type { LetXPathBundle, LetXPathLocator } from '@/core/engines/selector-studio/letxpathTypes'

const FIXTURE = `
  <main>
    <form id="login-form">
      <label for="user">User name</label>
      <input id="user" name="username" type="text" data-testid="user-field" class="field primary" />
      <input name="username" type="text" class="field" />
      <button type="submit" class="btn btn-primary">Sign in</button>
    </form>
    <table id="ledger">
      <tbody>
        <tr><th>Item</th><th>Amount</th></tr>
        <tr><td>Rent</td><td>1200</td></tr>
      </tbody>
    </table>
  </main>
`

function byId(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) throw new Error(`missing #${id}`)
  return element
}

function findLocator(
  bundle: LetXPathBundle | null,
  predicate: (locator: LetXPathLocator) => boolean,
): LetXPathLocator | undefined {
  return bundle?.locators.find(predicate)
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

describe('LetXPath host import safety', () => {
  const HOST_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'letxpath-host')
  const FORBIDDEN = [
    /app\/src\/content$/,
    /app\/src\/record$/,
    /service_worker/,
    /devtools/,
    /EmailTestingTab/,
    /anchorXPath/,
    /\/panel\//,
    /^react/,
  ]

  it('host modules never import content script glue, the recorder, the service worker, devtools, or panel code', () => {
    for (const file of ['xpathGlue.ts', 'engine.ts', 'snippets.ts', 'playwrightMatch.ts']) {
      const source = readFileSync(join(HOST_DIR, file), 'utf8')
      const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1])
      expect(specifiers.length).toBeGreaterThan(0)
      for (const specifier of specifiers) {
        for (const pattern of FORBIDDEN) {
          expect(specifier, `${file} imports ${specifier}`).not.toMatch(pattern)
        }
      }
    }
  })

  it('importing the engine registers no chrome listeners and does not change the page', async () => {
    vi.resetModules()
    const messageSpy = vi.spyOn(chrome.runtime.onMessage, 'addListener')
    const removedSpy = vi.spyOn(chrome.tabs.onRemoved, 'addListener')
    const before = document.body.innerHTML

    try {
      const fresh = await import('@letxpath/engine')

      expect(typeof fresh.buildLetXPathBundle).toBe('function')
      expect(messageSpy).not.toHaveBeenCalled()
      expect(removedSpy).not.toHaveBeenCalled()
      expect(document.body.innerHTML).toBe(before)
    } finally {
      messageSpy.mockRestore()
      removedSpy.mockRestore()
    }
  })
})

describe('buildLetXPathBundle', () => {
  it('reports tag, type, and a unique id as real XPath and CSS, with live match counts', () => {
    const bundle = buildLetXPathBundle(byId('user'))

    expect(bundle).not.toBeNull()
    expect(bundle?.tag).toBe('input')
    expect(bundle?.type).toBe('text')
    expect(findLocator(bundle ?? null, (l) => l.kind === 'xpath' && l.attribute === 'id')).toMatchObject({
      family: 'attribute',
      label: 'Unique ID',
      expression: "//*[@id='user']",
      matchCount: 1,
      intendedMatched: true,
    })
    expect(findLocator(bundle ?? null, (l) => l.kind === 'css' && l.attribute === 'id')).toMatchObject({
      expression: '#user',
      matchCount: 1,
      intendedMatched: true,
    })
  })

  it('emits a data-testid locator that targets only the picked input', () => {
    const bundle = buildLetXPathBundle(byId('user'))

    expect(findLocator(bundle, (l) => l.kind === 'xpath' && l.attribute === 'data-testid')).toMatchObject({
      expression: "//input[@data-testid='user-field']",
      matchCount: 1,
      intendedMatched: true,
    })
  })

  it('indexes a duplicated name so the second input resolves to itself', () => {
    const second = document.querySelectorAll<HTMLElement>('input[name="username"]')[1]
    const bundle = buildLetXPathBundle(second)

    const nameXPath = findLocator(bundle, (l) => l.kind === 'xpath' && l.attribute === 'name')
    expect(nameXPath?.expression).toBe("(//input[@name='username'])[2]")
    expect(nameXPath?.matchCount).toBe(1)
    expect(nameXPath?.intendedMatched).toBe(true)
    expect(findLocator(bundle, (l) => l.kind === 'xpath' && l.attribute === 'id')).toBeUndefined()
  })

  it('reports the table locator and row data for a table cell', () => {
    const cell = document.querySelectorAll<HTMLElement>('td')[1]
    const bundle = buildLetXPathBundle(cell)

    expect(bundle?.tag).toBe('td')
    expect(bundle?.table).not.toBeNull()
    expect(bundle?.table?.totalTables).toBe(1)
    expect(bundle?.table?.tableLocator).toBe("//table[@id='ledger']")
    expect(typeof bundle?.table?.tableData).toBe('string')
  })

  it('returns Playwright and Cypress rows for the target', () => {
    const bundle = buildLetXPathBundle(byId('user'))

    expect(bundle).not.toBeNull()
    expect(bundle!.playwright.length).toBeGreaterThan(0)
    for (const row of bundle!.playwright) {
      expect(row).toHaveLength(6)
      expect(row[2]).toMatch(/^(getBy\w+|locator)\(/)
    }
    expect(bundle!.cypress.length).toBeGreaterThan(0)
    for (const row of bundle!.cypress) {
      expect(row).toHaveLength(3)
      expect(row[2]).toMatch(/^cy\./)
    }
  })

  it('generates syntactically valid JavaScript in every Playwright and Cypress row', () => {
    const targets = [
      byId('user'),
      document.querySelectorAll<HTMLElement>('input[name="username"]')[1],
      document.querySelector<HTMLElement>('button') as HTMLElement,
    ]

    for (const target of targets) {
      const bundle = buildLetXPathBundle(target)
      expect(bundle).not.toBeNull()
      for (const row of bundle?.playwright ?? []) {
        expect(() => new Function(`return page.${row[2]}`), row[2]).not.toThrow()
      }
      for (const row of bundle?.cypress ?? []) {
        expect(() => new Function(`return ${row[2]}`), row[2]).not.toThrow()
      }
    }
  })

  it('re-quotes Cypress XPath rows that contain single quotes', () => {
    const bundle = buildLetXPathBundle(byId('user'))

    expect(bundle?.cypress.map((row) => row[2])).toContain(`cy.xpath("//*[@id='user']")`)
    expect(bundle?.cypress.map((row) => row[2])).toContain(`cy.get("#user")`)
  })

  it('returns null for detached elements, shadow hosts, and elements inside a shadow tree', () => {
    const detached = document.createElement('button')
    expect(buildLetXPathBundle(detached)).toBeNull()

    const host = document.createElement('div')
    host.id = 'widget'
    document.body.append(host)
    const root = host.attachShadow({ mode: 'open' })
    const inner = document.createElement('span')
    inner.textContent = 'inside'
    root.append(inner)

    expect(buildLetXPathBundle(host)).toBeNull()
    expect(buildLetXPathBundle(inner)).toBeNull()
  })

  it('leaves the page and shared state clean, and repeats identically', () => {
    const user = byId('user')
    const first = buildLetXPathBundle(user)
    const second = buildLetXPathBundle(user)

    expect(second).toEqual(first)
    expect(document.querySelectorAll('[letxxpath]')).toHaveLength(0)
    expect(document.querySelectorAll('[letxpath="letxpathtable"]')).toHaveLength(0)
    expect(state.XPATHDATA).toHaveLength(0)
    expect(state.CSSPATHDATA).toHaveLength(0)
    expect(state.webTableDetails).toBeNull()
  })

  it('removes the table marker even when the pick is inside a table', () => {
    buildLetXPathBundle(document.querySelectorAll<HTMLElement>('td')[0])

    expect(document.querySelectorAll('[letxpath="letxpathtable"]')).toHaveLength(0)
    expect(document.querySelectorAll('[letxxpath]')).toHaveLength(0)
  })
})

describe('countPlaywrightMatches', () => {
  it('counts Playwright expressions against the live DOM', () => {
    expect(countPlaywrightMatches("getByTestId('user-field')")).toEqual({ matchCount: 1 })
    expect(countPlaywrightMatches(`locator('input[name="username"]')`).matchCount).toBe(2)
    expect(countPlaywrightMatches("page.getByRole('button', { name: 'Sign in' })").matchCount).toBe(1)
  })

  it('returns zero matches without throwing for an expression that matches nothing', () => {
    expect(countPlaywrightMatches("getByTestId('missing-field')")).toEqual({ matchCount: 0 })
  })

  it('reports an error for an empty expression', () => {
    expect(countPlaywrightMatches('   ')).toEqual({ matchCount: 0, error: 'Empty locator' })
  })
})
