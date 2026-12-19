/**
 * LetXPath bundle attached to a picked element.
 *
 * Plain JSON-serializable data only: the bundle is persisted to chrome.storage.session by the picker.
 * `locators` and `table` carry no priority: letxpathMerge applies `attributePriority` later, so changing the
 * setting re-ranks without re-picking. The Playwright and Cypress rows are built at pick time, in the order of the
 * priority list passed to buildLetXPathBundle (upstream orders them that way), so they keep that order until the
 * next pick.
 */

/** Which family of upstream locator produced an entry. Drives candidate strategies in letxpathMerge. */
export type LetXPathFamily = 'attribute' | 'tag' | 'text' | 'label' | 'table' | 'axes' | 'closest'

/** Same default as upstream `state.selectorPriorityList` (app/src/state.ts). Used when no priority is given. */
export const DEFAULT_ATTRIBUTE_PRIORITY: readonly string[] = ['data-testid', 'id', 'name', 'class']

export interface LetXPathLocator {
  kind: 'xpath' | 'css'
  family: LetXPathFamily
  /** Upstream label kept for display, e.g. "Unique ID", "Text based XPath", "Following sibling XPath". */
  label: string
  /** Source HTML attribute for attribute-family entries (id, class, name, data-testid, ...). */
  attribute: string | null
  expression: string
  /** Matches on the live document at pick time. Null when the expression cannot be evaluated. */
  matchCount: number | null
  /** Whether the picked element is among the matches. */
  intendedMatched: boolean | null
}

/** [priority, label, javascript, python, java, csharp] as produced by upstream buildPlaywrightLocators. */
/**
 * [priority, label, javascript, python, java, csharp]. Each language cell is a locator expression relative to
 * `page`, without the `page.` prefix (for example `getByTestId('user-field')`), as upstream stores them.
 */
export type LetXPathPlaywrightRow = [number, string, string, string, string, string]

/** [priority, label, cypress command] as produced by upstream buildCypressLocators. */
export type LetXPathCypressRow = [number, string, string]

export interface LetXPathTable {
  /** XPath of the table that contains the picked cell. */
  tableLocator: string
  totalTables: number
  /** Positional path from the picked cell up to the table row. */
  tableData: string
}

/** LetXPath provenance on a candidate. Set when LetXPath produced the same locator, new or already in the list. */
export interface LetXPathCandidateMeta {
  family: LetXPathFamily
  attribute: string | null
  /** 1-based position of `attribute` in the attribute priority list. Attributes outside the list rank after it. */
  priorityRank: number
}

export interface LetXPathBundle {
  tag: string
  type: string | null
  locators: LetXPathLocator[]
  playwright: LetXPathPlaywrightRow[]
  cypress: LetXPathCypressRow[]
  pom: {
    variableName: string | null
    methodName: string | null
  }
  table: LetXPathTable | null
  frameXPath: string | null
}

/** How a locator is addressed. Matches the Selenium `By` families and the upstream code types. */
export type LocatorBy =
  | 'css'
  | 'xpath'
  | 'id'
  | 'name'
  | 'className'
  | 'tagName'
  | 'linkText'
  | 'partialLinkText'

export type PlaywrightLanguage = 'javascript' | 'python' | 'java' | 'csharp'

export type PomLanguage = 'jscs' | 'javacs'

export type PomAction = 'click' | 'send' | 'text' | 'attr'

export type PomTemplates = Record<PomAction, string>

export interface PomNames {
  variable: string
  method: string
}
