export type ScrapeColumnAttr = 'text' | 'href' | 'src' | 'alt' | 'title' | 'attr'

export type ScrapeColumnDataType = 'text' | 'url' | 'image' | 'number' | 'date' | 'email' | 'custom'

export type ScrapeTransformId =
  | 'trim'
  | 'normalizeWhitespace'
  | 'removeLineBreaks'
  | 'extractUrl'
  | 'extractEmail'
  | 'toNumber'
  | 'normalizeDate'
  | 'lower'
  | 'upper'
  | 'title'
  | 'replace'
  | 'prefix'
  | 'suffix'

export interface ScrapeTransform {
  id: ScrapeTransformId
  find?: string
  replace?: string
  value?: string
}

export interface ScrapeColumn {
  key: string
  label: string
  /** CSS selector relative to each row element */
  relativeSelector: string
  attr: ScrapeColumnAttr
  /** Used when attr is `attr` (including data-* attributes). */
  attributeName?: string
  hidden?: boolean
  order?: number
  dataType?: ScrapeColumnDataType
  transforms?: ScrapeTransform[]
}

export type ScrapePaginationMode = 'none' | 'click' | 'scroll' | 'numbered' | 'loadMore' | 'urlPattern'

export type ScrapeDedupeStrategy = 'none' | 'row' | 'url'

export interface ScrapeConfig {
  rowSelector: string
  columns: ScrapeColumn[]
  nextSelector?: string
  mode: ScrapePaginationMode
  delayMinMs: number
  delayMaxMs: number
  maxWaitMs: number
  maxPages: number
  maxRows?: number
  maxDurationMs?: number
  retryCount?: number
  waitForSelector?: string
  scrollBeforeExtract?: boolean
  stopOnError?: boolean
  dedupeStrategy?: ScrapeDedupeStrategy
  extractionTimeoutMs?: number
  urlPattern?: string
  waitForImages?: boolean
}

export const DEFAULT_SCRAPE_CONFIG: Omit<ScrapeConfig, 'rowSelector' | 'columns'> = {
  mode: 'none',
  delayMinMs: 1500,
  delayMaxMs: 3500,
  maxWaitMs: 20000,
  maxPages: 50,
  maxRows: 10_000,
  maxDurationMs: 15 * 60_000,
  retryCount: 1,
  scrollBeforeExtract: false,
  stopOnError: false,
  dedupeStrategy: 'row',
  extractionTimeoutMs: 15000,
  waitForImages: false,
}

export type ScrapeRow = Record<string, string>

export type ScrapeJobPhase =
  | 'idle'
  | 'detecting'
  | 'selecting'
  | 'preparing'
  | 'extracting'
  | 'waiting'
  | 'paginating'
  | 'paused'
  | 'resuming'
  | 'done'
  | 'stopped'
  | 'cancelled'
  | 'error'

export interface ScrapeJobState {
  tabId: number
  phase: ScrapeJobPhase
  pages: number
  rowCount: number
  rows: ScrapeRow[]
  rawRows?: ScrapeRow[]
  error?: string
  warning?: string
  config: ScrapeConfig
  startedAt: number
  updatedAt: number
  duplicatesSkipped?: number
}

export type DetectKind = 'table' | 'list' | 'cards'

export interface DetectCandidate {
  rowSelector: string
  containerSelector: string
  score: number
  rowCount: number
  sampleColumns: ScrapeColumn[]
  kind: DetectKind
  name: string
  columnCount: number
  /** 1–99, relative to the strongest candidate on this page. */
  confidence: number
  preview?: ScrapeRow[]
}

export type ScraperPickMode = 'row' | 'column' | 'next'

export interface ScraperPickResult {
  mode: ScraperPickMode
  selector: string
  rowSelector?: string
  matchCount?: number
  sample?: string
  attr?: ScrapeColumnAttr
  attributeName?: string
  at: number
}

export type ScraperViewMode = 'table' | 'compact' | 'card'

export type ScrapeFilterOp =
  | 'contains'
  | 'exact'
  | 'starts'
  | 'ends'
  | 'empty'
  | 'notEmpty'
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'

export interface ScrapeColumnFilter {
  columnKey: string
  op: ScrapeFilterOp
  value?: string
}

export interface ScrapeTemplate {
  id: string
  name: string
  domain: string
  urlPattern?: string
  rowSelector: string
  columns: ScrapeColumn[]
  pagination: {
    mode: ScrapePaginationMode
    nextSelector?: string
    urlPattern?: string
    maxPages: number
  }
  advanced: Pick<
    ScrapeConfig,
    | 'delayMinMs'
    | 'delayMaxMs'
    | 'maxWaitMs'
    | 'maxRows'
    | 'maxDurationMs'
    | 'retryCount'
    | 'scrollBeforeExtract'
    | 'stopOnError'
    | 'dedupeStrategy'
    | 'extractionTimeoutMs'
    | 'waitForImages'
    | 'waitForSelector'
  >
  exportPrefs?: {
    includeHeaders?: boolean
    includeHidden?: boolean
  }
  createdAt: number
  updatedAt: number
  lastUsedAt?: number
}

export type ScrapeHistoryStatus = 'success' | 'stopped' | 'cancelled' | 'error'

export interface ScrapeHistoryEntry {
  id: string
  url: string
  domain: string
  timestamp: number
  templateId?: string
  templateName?: string
  rowCount: number
  pages: number
  columns: Array<{ key: string; label: string }>
  durationMs: number
  status: ScrapeHistoryStatus
  error?: string
  /** Truncated snapshot of extracted rows for re-export. */
  rows?: ScrapeRow[]
  columnDefs?: ScrapeColumn[]
  truncated?: boolean
}

export interface SelectorValidation {
  ok: boolean
  count: number
  samples: string[]
  error?: string
}
