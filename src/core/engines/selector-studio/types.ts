import type { LetXPathBundle, LetXPathCandidateMeta } from './letxpathTypes'

export type SelectorKind = 'css' | 'xpath'

export type SelectorStrategy =
  | 'id'
  | 'test-attribute'
  | 'semantic'
  | 'attribute'
  | 'letxpath-priority'
  | 'class'
  | 'compound'
  | 'text'
  | 'letxpath-text'
  | 'relative'
  | 'parent-child'
  | 'sibling'
  | 'structural'
  | 'ancestor'
  | 'predicate'
  | 'nth'
  | 'has'
  | 'letxpath-label'
  | 'letxpath-axes'
  | 'letxpath-table'
  | 'scope'
  | 'shadow'
  | 'frame'

export type Uniqueness = 'unique' | 'multiple' | 'none' | 'unknown'

export type RankMode = 'stable' | 'shortest' | 'readable' | 'specific' | 'automation'

/** Keep existing ids: `defaultFramework` is persisted in chrome.storage. */
export type FrameworkId = 'selenium' | 'playwright' | 'puppeteer' | 'cypress' | 'webdriverio' | 'protractor' | 'pom'

export type CandidateContext = 'browser' | 'requires-shadow' | 'requires-frame' | 'cannot-verify'

export interface AncestorNode {
  tag: string
  id: string
  classes: string[]
  attributes: Record<string, string>
  indexAmongSameTag: number
  indexAmongSiblings: number
}

export interface SiblingSummary {
  tag: string
  id: string
  classes: string[]
  attributes: Record<string, string>
  text: string
}

export interface LabelAssociation {
  text: string
  relationship: 'for' | 'wrapping' | 'preceding-sibling'
}

export interface ShadowHostInfo {
  tag: string
  id: string
  classes: string[]
  attributes: Record<string, string>
  mode: 'open' | 'closed'
}

export interface FrameContext {
  url: string
  sameOrigin: boolean
  isTop: boolean
}

export interface SelectorSnapshot {
  /** LetXPath locators for the picked element, attached by the picker. Absent on legacy and devtools captures. */
  letxpath?: LetXPathBundle
  tag: string
  id: string
  classes: string[]
  attributes: Record<string, string>
  text: string
  ownText: string
  parentChain: AncestorNode[]
  indexAmongSameTag: number
  indexAmongSiblings: number
  label: LabelAssociation | null
  previousSibling: SiblingSummary | null
  nextSibling: SiblingSummary | null
  namespaceURI: string | null
  isSvg: boolean
  connected: boolean
  shadowHosts: ShadowHostInfo[]
  frame: FrameContext
  identityPath: string
  idUnique: boolean | null
  testIdUnique: boolean | null
  pageUrl: string
}

export interface SelectorCandidate {
  id: string
  kind: SelectorKind
  strategy: SelectorStrategy
  expression: string
  context: CandidateContext
  uniqueness: Uniqueness
  matchCount: number | null
  intendedMatched: boolean | null
  syntaxValid: boolean | null
  score: number
  reasons: string[]
  warnings: string[]
  /** Nested CSS/XPath steps when a single expression cannot cross a shadow root. */
  piercePath?: string[]
  /** When display text is not a valid DOM query (e.g. jQuery), evaluate with this instead. */
  evaluateAs?: ValidationQuery
  /** Set when LetXPath produced this locator too (new candidate or an existing one it matched). */
  letxpath?: LetXPathCandidateMeta
}

export interface ValidationQuery {
  kind: 'css' | 'xpath'
  expression: string
}

export interface EvaluationResult {
  syntaxValid: boolean
  matchCount: number
  error?: string
  intendedMatched: boolean | null
}

export interface FrameworkSnippet {
  framework: FrameworkId
  label: string
  language: 'python' | 'typescript' | 'javascript' | 'java' | 'csharp'
  api: string
  locator: string
  code: string
}

export const TEST_ATTRIBUTES = ['data-testid', 'data-test', 'data-qa', 'data-cy'] as const

export const STABLE_ATTRIBUTES = [
  ...TEST_ATTRIBUTES,
  'name',
  'aria-label',
  'title',
  'role',
  'placeholder',
  'type',
  'href',
  'value',
  'alt',
  'for',
] as const

/** Tie-break order when scores are equal. Existing relative order is unchanged; LetXPath strategies sit beside their kin. */
export const STRATEGY_PRIORITY: Record<SelectorStrategy, number> = {
  'test-attribute': 0,
  id: 1,
  semantic: 2,
  attribute: 3,
  'letxpath-priority': 4,
  compound: 5,
  class: 6,
  'letxpath-label': 7,
  relative: 8,
  'letxpath-axes': 9,
  ancestor: 10,
  'parent-child': 11,
  sibling: 12,
  text: 13,
  'letxpath-text': 14,
  predicate: 15,
  has: 16,
  nth: 17,
  'letxpath-table': 18,
  scope: 19,
  structural: 20,
  shadow: 21,
  frame: 22,
}

export const RANK_MODES: RankMode[] = ['stable', 'shortest', 'readable', 'specific', 'automation']
