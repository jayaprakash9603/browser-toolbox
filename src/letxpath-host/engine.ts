/**
 * LetXPath bundle builder for one picked element.
 *
 * Runs on the page (content script bundle) and is imported lazily by the element picker on click.
 * Output is plain data and does not depend on any upstream UI module.
 */
import { buildCypressLocators } from '@letxpath-upstream/app/src/cypressLocators'
import { buildPlaywrightLocators } from '@letxpath-upstream/app/src/playwrightLocators'
import {
  DEFAULT_ATTRIBUTE_PRIORITY,
  type LetXPathBundle,
  type LetXPathCypressRow,
  type LetXPathLocator,
  type LetXPathPlaywrightRow,
} from '@/core/engines/selector-studio/letxpathTypes'
import { stringLiteral } from './snippets'
import { collectLocators, type GlueEntry } from './xpathGlue'

export interface LetXPathBundleOptions {
  /** Priority list for the Playwright and Cypress rows, highest first. Defaults to upstream's list. */
  priority?: readonly string[]
}

/** `cy.get('…')` or `cy.xpath('…')`, optionally followed by `.eq(n)`. Upstream builds these by raw interpolation. */
const CYPRESS_QUOTED_CALL = /^cy\.(get|xpath)\('([\s\S]*)'\)((?:\.eq\(\d+\))?)$/

/**
 * Upstream interpolates the selector or XPath raw inside single quotes, so any single quote in it breaks the code:
 * `cy.xpath('//*[@id='user']')`. The captured text is exactly the selector, so it is re-emitted as a string literal.
 * `cy.contains(...)` rows are escaped by upstream already and pass through unchanged.
 */
export function repairCypressCall(call: string): string {
  const match = CYPRESS_QUOTED_CALL.exec(call)
  if (!match) return call
  const [, method, inner, suffix] = match
  return `cy.${method}(${stringLiteral(inner)})${suffix}`
}

/** Row builders read the DOM, so one failing builder must not drop the other framework rows. */
function safeRows<Row>(build: () => Row[]): Row[] {
  try {
    return build()
  } catch {
    return []
  }
}

function dedupe(entries: GlueEntry[]): GlueEntry[] {
  const seen = new Set<string>()
  return entries.filter((entry) => {
    const key = `${entry.kind}\u0000${entry.expression}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function measure(
  entry: GlueEntry,
  doc: Document,
  element: HTMLElement,
): { matchCount: number | null; intendedMatched: boolean | null } {
  try {
    if (entry.kind === 'xpath') {
      const snapshot = doc.evaluate(entry.expression, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
      let intended = false
      for (let index = 0; index < snapshot.snapshotLength; index += 1) {
        if (snapshot.snapshotItem(index) === element) {
          intended = true
          break
        }
      }
      return { matchCount: snapshot.snapshotLength, intendedMatched: intended }
    }
    const matches = Array.from(doc.querySelectorAll(entry.expression))
    return { matchCount: matches.length, intendedMatched: matches.includes(element) }
  } catch {
    return { matchCount: null, intendedMatched: null }
  }
}

function toLocator(entry: GlueEntry, doc: Document, element: HTMLElement): LetXPathLocator {
  const { matchCount, intendedMatched } = measure(entry, doc, element)
  return {
    kind: entry.kind,
    family: entry.family,
    label: entry.label,
    attribute: entry.attribute,
    expression: entry.expression,
    matchCount,
    intendedMatched,
  }
}

/**
 * Builds the LetXPath bundle for a picked element.
 * Returns null when the element is detached, is a shadow host, or sits inside a shadow tree.
 * Upstream throws "shadow dom not yet supported" for the same cases (content.ts buildXpath), so the picker
 * reports those picks without a LetXPath bundle.
 */
export function buildLetXPathBundle(element: Element, options: LetXPathBundleOptions = {}): LetXPathBundle | null {
  const target = element as HTMLElement
  if (!target || typeof target.tagName !== 'string' || !target.isConnected) return null
  if (target.shadowRoot != null || target.getRootNode() !== target.ownerDocument) return null

  // Upstream takes a mutable array and may sort it, so each call gets its own copy.
  const priority = [...(options.priority ?? DEFAULT_ATTRIBUTE_PRIORITY)]
  const doc = target.ownerDocument
  let glue: ReturnType<typeof collectLocators>
  try {
    glue = collectLocators(target)
  } catch {
    return null
  }

  const entries = dedupe(glue.entries)
  const locators = entries.map((entry) => toLocator(entry, doc, target))
  const xpathRows: [number, string, string][] = []
  const cssRows: [number, string, string][] = []
  for (const entry of entries) {
    const row: [number, string, string] = [xpathRows.length + cssRows.length + 1, entry.label, entry.expression]
    if (entry.kind === 'xpath') xpathRows.push(row)
    else cssRows.push(row)
  }

  const playwright = safeRows<LetXPathPlaywrightRow>(() =>
    buildPlaywrightLocators(target, xpathRows, cssRows, priority),
  )
  const cypress = safeRows<LetXPathCypressRow>(() =>
    buildCypressLocators(target, xpathRows, cssRows, priority).map(
      ([priority, label, call]): LetXPathCypressRow => [priority, label, repairCypressCall(call)],
    ),
  )

  return {
    tag: glue.tag,
    type: glue.type,
    locators,
    playwright,
    cypress,
    pom: { variableName: glue.variableName, methodName: glue.methodName },
    table: glue.table
      ? {
          tableLocator: glue.table.tableLocator,
          totalTables: glue.table.totalTables,
          tableData: glue.table.tableData,
        }
      : null,
    frameXPath: glue.frameXPath,
  }
}
