import './i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { classifyTabUrl } from '@/chrome/contentScriptClient'
import {
  DEFAULT_SCRAPE_CONFIG,
  analyzeQuality,
  applyTransforms,
  exportScrapeCsv,
  uniqueRows,
  type DetectCandidate,
  type QualitySuggestionId,
  type ScrapeColumn,
  type ScrapeConfig,
  type ScrapeHistoryEntry,
  type ScrapePaginationMode,
  type ScrapeRow,
  type ScrapeTemplate,
  type ScraperPickMode,
  type ScraperViewMode,
} from '@/core/scraper'
import { toolRegistry } from '@/core/registry'
import { downloadBlob } from '@/features/netmon/download'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import { CandidatesPanel } from './CandidatesPanel'
import { ColumnDialog, type ColumnDraft } from './ColumnDialog'
import { ExtractorToolbar } from './ExtractorToolbar'
import { HistoryView } from './HistoryView'
import { QualityDialog } from './QualityDialog'
import { ResultsWorkspace } from './ResultsWorkspace'
import { SelectorCard } from './SelectorCard'
import { TemplatesView } from './TemplatesView'
import {
  clearHistory,
  deleteHistoryEntry,
  deleteTemplate,
  duplicateTemplate,
  exportTemplatesJson,
  loadHistory,
  loadPrefs,
  loadTemplates,
  parseImportedTemplates,
  saveHistoryEntry,
  savePrefs,
  upsertTemplate,
} from './persistence'
import {
  cancelJob,
  cancelPick,
  clearHighlights,
  detectGrid,
  extractRows,
  highlightSelector,
  pauseJob,
  resumeJob,
  resolveScraperTab,
  startJob,
  startPick,
  stopJob,
  suggestNext,
  testSelector,
} from './service'
import { useScraperJob } from './useScraperJob'

type WorkspaceTab = 'scraper' | 'templates' | 'history'

function safeHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'page'
  }
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

export default function DataScraperTool() {
  const { t } = useTranslation()
  const tool = toolRegistry.get('data.data-scraper')
  if (!tool) throw new Error('data.data-scraper')

  const [tabId, setTabId] = useState<number>()
  const [pageUrl, setPageUrl] = useState('')
  const [host, setHost] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('scraper')
  const [candidateIndex, setCandidateIndex] = useState(0)
  const [candidates, setCandidates] = useState<DetectCandidate[]>([])
  const [showCandidates, setShowCandidates] = useState(false)
  const [gridVisible, setGridVisible] = useState(false)
  const [pickMode, setPickMode] = useState<ScraperPickMode | null>(null)
  const [rowSelector, setRowSelector] = useState('')
  const [columns, setColumns] = useState<ScrapeColumn[]>([])
  const [rows, setRows] = useState<ScrapeRow[]>([])
  const [rawRows, setRawRows] = useState<ScrapeRow[]>([])
  const [nextSelector, setNextSelector] = useState('')
  const [urlPattern, setUrlPattern] = useState('')
  const [mode, setMode] = useState<ScrapePaginationMode>('none')
  const [delayMin, setDelayMin] = useState(DEFAULT_SCRAPE_CONFIG.delayMinMs)
  const [delayMax, setDelayMax] = useState(DEFAULT_SCRAPE_CONFIG.delayMaxMs)
  const [maxWait, setMaxWait] = useState(DEFAULT_SCRAPE_CONFIG.maxWaitMs)
  const [maxPages, setMaxPages] = useState(DEFAULT_SCRAPE_CONFIG.maxPages)
  const [maxRows, setMaxRows] = useState(DEFAULT_SCRAPE_CONFIG.maxRows ?? 10_000)
  const [maxDurationMin, setMaxDurationMin] = useState(15)
  const [retryCount, setRetryCount] = useState(1)
  const [scrollBefore, setScrollBefore] = useState(false)
  const [waitImages, setWaitImages] = useState(false)
  const [waitForSelector, setWaitForSelector] = useState('')
  const [stopOnError, setStopOnError] = useState(false)
  const [dedupeByUrl, setDedupeByUrl] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [matchCount, setMatchCount] = useState<number | null>(null)
  const [selectorError, setSelectorError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ScraperViewMode>('table')
  const [columnOpen, setColumnOpen] = useState(false)
  const [columnDraft, setColumnDraft] = useState<ColumnDraft | null>(null)
  const [qualityOpen, setQualityOpen] = useState(false)
  const [templates, setTemplates] = useState<ScrapeTemplate[]>([])
  const [history, setHistory] = useState<ScrapeHistoryEntry[]>([])
  const [editingTemplateId, setEditingTemplateId] = useState<string | undefined>()
  const savedJobRef = useRef<number | null>(null)

  const { job, pick, setPick } = useScraperJob(tabId)

  const config: ScrapeConfig = useMemo(
    () => ({
      rowSelector,
      columns,
      nextSelector: nextSelector || undefined,
      urlPattern: urlPattern || undefined,
      mode,
      delayMinMs: clampInt(delayMin, 0, 60_000),
      delayMaxMs: clampInt(Math.max(delayMin, delayMax), 0, 120_000),
      maxWaitMs: clampInt(maxWait, 500, 120_000),
      maxPages: clampInt(maxPages, 1, 500),
      maxRows: clampInt(maxRows, 1, 50_000),
      maxDurationMs: clampInt(maxDurationMin, 1, 120) * 60_000,
      retryCount: clampInt(retryCount, 0, 5),
      scrollBeforeExtract: scrollBefore,
      waitForImages: waitImages,
      waitForSelector: waitForSelector.trim() || undefined,
      stopOnError,
      dedupeStrategy: dedupeByUrl ? 'url' : 'row',
      extractionTimeoutMs: clampInt(maxWait, 500, 120_000),
    }),
    [
      rowSelector,
      columns,
      nextSelector,
      urlPattern,
      mode,
      delayMin,
      delayMax,
      maxWait,
      maxPages,
      maxRows,
      maxDurationMin,
      retryCount,
      scrollBefore,
      waitImages,
      waitForSelector,
      stopOnError,
      dedupeByUrl,
    ],
  )

  const notify = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2800)
  }

  const beginPick = async (nextMode: ScraperPickMode, contextRowSelector?: string) => {
    if (tabId == null) return
    setError(null)
    try {
      await startPick(tabId, nextMode, contextRowSelector)
      setPickMode(nextMode)
      setGridVisible(false)
    } catch (e) {
      setPickMode(null)
      setError(e instanceof Error ? e.message : 'Pick failed')
    }
  }

  const cancelActivePick = async () => {
    if (tabId == null) return
    try {
      await cancelPick(tabId)
      setPickMode(null)
      setGridVisible(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel pick')
    }
  }

  const toggleGrid = async () => {
    if (tabId == null || !rowSelector) return
    try {
      if (gridVisible) {
        await clearHighlights(tabId)
        setGridVisible(false)
        return
      }
      await highlightSelector(tabId, rowSelector, candidates[candidateIndex]?.containerSelector)
      setGridVisible(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update grid visibility')
    }
  }

  const refreshTab = useCallback(async () => {
    try {
      const { tabId: id, url } = await resolveScraperTab()
      const blocked = classifyTabUrl(url)
      if (blocked) {
        throw new Error(
          'Open a normal website tab, click it once, then run Auto-detect again. (Extension and browser system pages cannot be scraped.)',
        )
      }
      setTabId(id)
      setPageUrl(url)
      setHost(safeHost(url))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tab error')
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshTab()
      void loadTemplates().then(setTemplates)
      void loadHistory().then(setHistory)
      void loadPrefs().then((prefs) => {
        setViewMode(prefs.viewMode)
        setWorkspaceTab(prefs.workspaceTab)
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshTab])

  useEffect(() => {
    return () => {
      if (tabId != null) void clearHighlights(tabId)
    }
  }, [tabId])

  const activeJobRef = useRef(false)
  useEffect(() => {
    const currentPhase = job?.phase
    if (!job || !currentPhase) return
    if (['extracting', 'paginating', 'waiting', 'preparing', 'resuming'].includes(currentPhase)) {
      activeJobRef.current = true
      return
    }
    if (!activeJobRef.current) return
    if (!['done', 'stopped', 'cancelled', 'error'].includes(currentPhase)) return
    activeJobRef.current = false
    if (savedJobRef.current === job.startedAt) return
    savedJobRef.current = job.startedAt
    void saveHistoryEntry({
      url: pageUrl,
      domain: host,
      timestamp: job.updatedAt,
      rowCount: job.rowCount,
      pages: job.pages,
      columns: columns.map((c) => ({ key: c.key, label: c.label })),
      durationMs: Math.max(0, job.updatedAt - job.startedAt),
      status:
        currentPhase === 'error'
          ? 'error'
          : currentPhase === 'cancelled'
            ? 'cancelled'
            : currentPhase === 'stopped'
              ? 'stopped'
              : 'success',
      error: job.error,
      rows: job.rows,
      columnDefs: columns,
    }).then(() => loadHistory().then(setHistory))
    const finishedRows = job.rows
    const finishedRaw = job.rawRows
    void Promise.resolve().then(() => {
      setRows(finishedRows)
      if (finishedRaw) setRawRows(finishedRaw)
    })
  }, [job, pageUrl, host, columns])

  useEffect(() => {
    if (!pick || tabId == null) return
    const result = pick
    const id = tabId
    void Promise.resolve().then(() => {
      if (result.mode === 'row' && result.rowSelector) {
        setRowSelector(result.rowSelector)
        setMatchCount(result.matchCount ?? null)
        notify(`Row selector set · ${result.matchCount ?? '?'} matches`)
        void extractRows(id, { ...config, rowSelector: result.rowSelector }).then(({ rows: r, rawRows: raw }) => {
          setRows(r)
          if (raw) setRawRows(raw)
        })
      }
      if (result.mode === 'column' && result.selector) {
        setColumnDraft({
          label: `Column ${columns.length + 1}`,
          relativeSelector: result.selector,
          attr: result.attr ?? 'text',
          attributeName: result.attributeName,
          transformIds: ['trim'],
          sample: result.sample,
          matchCount: result.matchCount,
        })
        setColumnOpen(true)
      }
      if (result.mode === 'next') {
        setNextSelector(result.selector)
        notify('Next-page selector set')
      }
      setPickMode(null)
      setGridVisible(true)
      setPick(null)
    })
  }, [pick, tabId, columns.length, config, setPick])

  const applyCandidate = async (
    data: {
      candidate: DetectCandidate
      candidates?: DetectCandidate[]
      candidateIndex: number
      candidateCount: number
    },
    activeTabId = tabId,
  ) => {
    setCandidates(data.candidates ?? [data.candidate])
    setCandidateIndex(data.candidateIndex)
    setShowCandidates(true)
    setRowSelector(data.candidate.rowSelector)
    setColumns(data.candidate.sampleColumns)
    setMatchCount(data.candidate.rowCount)
    setGridVisible(true)
    if (activeTabId == null) return
    const { rows: r, rawRows: raw } = await extractRows(activeTabId, {
      ...config,
      rowSelector: data.candidate.rowSelector,
      columns: data.candidate.sampleColumns,
    })
    setRows(r)
    if (raw) setRawRows(raw)
    const next = await suggestNext(activeTabId)
    if (next.selector) setNextSelector(next.selector)
    if (next.loadMoreSelector && !next.selector) setNextSelector(next.loadMoreSelector)
  }

  const runDetect = async (index = 0) => {
    setError(null)
    try {
      const resolved = await resolveScraperTab()
      setTabId(resolved.tabId)
      setPageUrl(resolved.url)
      setHost(safeHost(resolved.url))
      const data = await detectGrid(resolved.tabId, index)
      await applyCandidate(data, resolved.tabId)
      notify(`Detected ${data.candidateCount} grid${data.candidateCount === 1 ? '' : 's'}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Detect failed')
    }
  }

  const runExtract = async () => {
    if (tabId == null || !rowSelector) return
    try {
      const { rows: r, rawRows: raw } = await extractRows(tabId, config)
      setRows(r)
      if (raw) setRawRows(raw)
      const tested = await testSelector(tabId, rowSelector)
      setMatchCount(tested.count)
      setSelectorError(tested.error ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extract failed')
    }
  }

  const phase = job?.phase ?? 'idle'
  const crawling = ['extracting', 'paginating', 'waiting', 'preparing', 'resuming'].includes(phase)
  const displayRows = crawling || phase === 'paused' ? (job?.rows ?? rows) : rows

  const runCrawlToggle = async () => {
    if (tabId == null) return
    setError(null)
    if (crawling) {
      await pauseJob(tabId)
      return
    }
    if (phase === 'paused') {
      await resumeJob(tabId)
      return
    }
    const extracted = await extractRows(tabId, config)
    setRows(extracted.rows)
    if (extracted.rawRows) setRawRows(extracted.rawRows)
    await startJob(tabId, config, extracted.rows)
  }

  const runStop = async () => {
    if (tabId == null) return
    await stopJob(tabId)
  }

  const runCancel = async () => {
    if (tabId == null) return
    await cancelJob(tabId)
  }

  const applyTemplate = async (tpl: ScrapeTemplate) => {
    setEditingTemplateId(tpl.id)
    setRowSelector(tpl.rowSelector)
    setColumns(tpl.columns)
    setMode(tpl.pagination.mode)
    setNextSelector(tpl.pagination.nextSelector ?? '')
    setUrlPattern(tpl.pagination.urlPattern ?? '')
    setMaxPages(tpl.pagination.maxPages)
    setDelayMin(tpl.advanced.delayMinMs)
    setDelayMax(tpl.advanced.delayMaxMs)
    setMaxWait(tpl.advanced.maxWaitMs)
    if (tpl.advanced.maxRows) setMaxRows(tpl.advanced.maxRows)
    setWaitForSelector(tpl.advanced.waitForSelector ?? '')
    setWaitImages(Boolean(tpl.advanced.waitForImages))
    setScrollBefore(Boolean(tpl.advanced.scrollBeforeExtract))
    setStopOnError(Boolean(tpl.advanced.stopOnError))
    setDedupeByUrl(tpl.advanced.dedupeStrategy === 'url')
    setWorkspaceTab('scraper')
    void savePrefs({ workspaceTab: 'scraper' })
    notify(`Loaded “${tpl.name}”`)
    if (tabId == null) return
    const rowTest = await testSelector(tabId, tpl.rowSelector)
    setMatchCount(rowTest.count)
    const invalidColumns: string[] = []
    for (const col of tpl.columns) {
      if (col.hidden) continue
      const colTest = await testSelector(tabId, col.relativeSelector || '*', tpl.rowSelector, col)
      if (!colTest.ok || colTest.count === 0) invalidColumns.push(col.label)
    }
    const problems = [
      rowTest.error ?? (rowTest.count === 0 ? 'Row selector matched 0 elements' : null),
      invalidColumns.length ? `Invalid column selectors: ${invalidColumns.join(', ')}` : null,
    ].filter(Boolean)
    setSelectorError(problems[0] ?? null)
    if (host && tpl.domain && !host.replace(/^www\./, '').includes(tpl.domain.replace(/^www\./, ''))) {
      setError(`Template is for ${tpl.domain}. Current tab is ${host}. Selectors may not match.`)
    } else if (problems.length) {
      setError(problems.join('. '))
    } else {
      setError(null)
    }
    if (tabId != null && rowTest.ok && rowTest.count > 0) {
      const extracted = await extractRows(tabId, {
        ...config,
        rowSelector: tpl.rowSelector,
        columns: tpl.columns,
        mode: tpl.pagination.mode,
        nextSelector: tpl.pagination.nextSelector,
        urlPattern: tpl.pagination.urlPattern,
      })
      setRows(extracted.rows)
      if (extracted.rawRows) setRawRows(extracted.rawRows)
    }
  }

  const saveAsTemplate = async (name?: string) => {
    const tpl = await upsertTemplate({
      id: editingTemplateId,
      name: name || `${host} scrape`,
      domain: host,
      urlPattern: pageUrl,
      rowSelector,
      columns,
      pagination: { mode, nextSelector: nextSelector || undefined, urlPattern: urlPattern || undefined, maxPages },
      advanced: {
        delayMinMs: config.delayMinMs,
        delayMaxMs: config.delayMaxMs,
        maxWaitMs: config.maxWaitMs,
        maxRows: config.maxRows,
        maxDurationMs: config.maxDurationMs,
        retryCount: config.retryCount,
        scrollBeforeExtract: config.scrollBeforeExtract,
        stopOnError: config.stopOnError,
        dedupeStrategy: config.dedupeStrategy,
        extractionTimeoutMs: config.extractionTimeoutMs,
        waitForImages: config.waitForImages,
        waitForSelector: config.waitForSelector,
      },
      lastUsedAt: Date.now(),
    })
    setEditingTemplateId(tpl.id)
    setTemplates(await loadTemplates())
    notify(`Saved “${tpl.name}”`)
  }

  const quality = useMemo(() => analyzeQuality(displayRows, columns), [displayRows, columns])

  const applyQuality = (id: QualitySuggestionId) => {
    if (id === 'removeDuplicates') {
      if (!window.confirm('Remove duplicate rows from the visible results? This does not change the original extract until you crawl again.')) {
        return
      }
      setRows(uniqueRows(displayRows, columns))
      notify('Duplicate rows removed. Original extract is still in history after the next crawl.')
    }
    if (id === 'hideEmptyColumns') {
      const empty = new Set(quality.emptyColumns.map((c) => c.key))
      setColumns((prev) => prev.map((c) => (empty.has(c.key) ? { ...c, hidden: true } : c)))
    }
    if (id === 'normalizeWhitespace' || id === 'convertNumeric' || id === 'normalizeDates') {
      const extra =
        id === 'convertNumeric' ? ({ id: 'toNumber' } as const) : id === 'normalizeDates' ? ({ id: 'normalizeDate' } as const) : ({ id: 'normalizeWhitespace' } as const)
      setRows((prev) =>
        prev.map((row, i) => {
          const raw = rawRows[i] ?? row
          const next: ScrapeRow = { ...row }
          for (const col of columns) {
            next[col.key] = applyTransforms(raw[col.key] ?? row[col.key] ?? '', [extra, ...(col.transforms ?? [])])
          }
          return next
        }),
      )
    }
  }

  const elapsed =
    job?.startedAt != null ? `${Math.max(0, (job.updatedAt - job.startedAt) / 1000).toFixed(1)}s` : '—'

  const extractLabel = crawling
    ? t('dataScraper.pauseCrawl')
    : phase === 'paused'
      ? t('dataScraper.resumeCrawl')
      : t('dataScraper.startCrawl')

  const phaseTone =
    crawling || phase === 'resuming'
      ? 'run'
      : phase === 'paused'
        ? 'pause'
        : phase === 'error'
          ? 'error'
          : phase === 'idle'
            ? 'idle'
            : 'done'

  const tabs: { id: WorkspaceTab; label: string; count?: number }[] = [
    { id: 'scraper', label: t('dataScraper.tabExtractor') },
    { id: 'templates', label: t('dataScraper.tabTemplates'), count: templates.length || undefined },
    { id: 'history', label: t('dataScraper.tabHistory') },
  ]

  return (
    <ToolPage tool={tool} contentClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-1.5">
          <div className="flex rounded-lg bg-muted p-0.5 text-xs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={cn(
                  'rounded-md px-2.5 py-1',
                  workspaceTab === tab.id ? 'bg-background font-semibold shadow-xs' : 'text-muted-foreground',
                )}
                onClick={() => {
                  setWorkspaceTab(tab.id)
                  void savePrefs({ workspaceTab: tab.id })
                }}
              >
                {tab.label}
                {tab.count != null && (
                  <span className="ml-1 rounded-full bg-muted-foreground/20 px-1 text-[9px]">{tab.count}</span>
                )}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 items-center justify-end gap-1">
            {pickMode && (
              <Button type="button" size="xs" variant="outline" onClick={() => void cancelActivePick()}>
                {t('dataScraper.cancelPick')}
              </Button>
            )}
            <div className="flex min-w-0 items-center gap-1 rounded-full border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span className="max-w-[90px] truncate text-foreground">{host || 'no tab'}</span>
            </div>
          </div>
        </div>

        {error && <p className="mx-3 mt-2 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

        {workspaceTab === 'scraper' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 pb-2">
              <ExtractorToolbar
                candidateCount={candidates.length}
                canPickColumn={Boolean(rowSelector)}
                gridVisible={gridVisible}
                disabled={!tabId}
                onDetect={() => void runDetect(0)}
                onTryAnother={() => {
                  const next = (candidateIndex + 1) % Math.max(candidates.length, 1)
                  void runDetect(next)
                }}
                onToggleGrid={() => void toggleGrid()}
                onPickRows={() => {
                  if (!tabId) return
                  notify('Hover the page and click a repeated row. Press Escape on the page to cancel.')
                  void beginPick('row', rowSelector)
                }}
                onAddColumn={() => {
                  setColumnDraft({
                    label: `Column ${columns.length + 1}`,
                    relativeSelector: '',
                    attr: 'text',
                    transformIds: ['trim'],
                  })
                  setColumnOpen(true)
                }}
                onRefresh={() => void runExtract()}
              />
              {showCandidates && (
                <CandidatesPanel
                  candidates={candidates}
                  selectedIndex={candidateIndex}
                  onClose={() => setShowCandidates(false)}
                  onSelect={(index) => {
                    const c = candidates[index]
                    if (!c || tabId == null) return
                    setCandidateIndex(index)
                    void highlightSelector(tabId, c.rowSelector, c.containerSelector)
                    void applyCandidate({
                      candidate: c,
                      candidates,
                      candidateIndex: index,
                      candidateCount: candidates.length,
                    })
                    setShowCandidates(false)
                  }}
                />
              )}
              <SelectorCard
                rowSelector={rowSelector}
                matchCount={matchCount}
                selectorError={selectorError}
                nextSelector={nextSelector}
                urlPattern={urlPattern}
                mode={mode}
                maxPages={maxPages}
                maxRows={maxRows}
                delayMin={delayMin}
                delayMax={delayMax}
                maxWait={maxWait}
                maxDurationMin={maxDurationMin}
                retryCount={retryCount}
                scrollBefore={scrollBefore}
                waitImages={waitImages}
                waitForSelector={waitForSelector}
                stopOnError={stopOnError}
                dedupeByUrl={dedupeByUrl}
                columns={columns}
                settingsOpen={settingsOpen}
                crawling={crawling || phase === 'paused'}
                canStart={Boolean(rowSelector)}
                phaseLabel={`${t('dataScraper.phase')}: ${phase}`}
                phaseTone={phaseTone}
                metrics={`${job?.pages ?? 1} ${t('dataScraper.pages')} · ${displayRows.length} ${t('dataScraper.rows')}${job?.duplicatesSkipped ? ` · ${job.duplicatesSkipped} dupes skipped` : ''} · ${elapsed}${job?.error ? ` · ${job.error}` : ''}`}
                extractLabel={extractLabel}
                onRowSelector={setRowSelector}
                onTestRow={() => {
                  if (!tabId || !rowSelector) return
                  void testSelector(tabId, rowSelector).then((res) => {
                    setMatchCount(res.count)
                    setSelectorError(res.error ?? (res.count === 0 ? 'No matches' : null))
                    if (res.ok) {
                      void highlightSelector(tabId, rowSelector).then(() => setGridVisible(true))
                    }
                  })
                }}
                onPickRows={() => {
                  if (tabId != null) void beginPick('row', rowSelector)
                }}
                onNextSelector={setNextSelector}
                onPickNext={() => {
                  if (tabId != null) void beginPick('next')
                }}
                onUrlPattern={setUrlPattern}
                onMode={setMode}
                onMaxPages={setMaxPages}
                onMaxRows={setMaxRows}
                onDelayMin={setDelayMin}
                onDelayMax={setDelayMax}
                onMaxWait={setMaxWait}
                onMaxDurationMin={setMaxDurationMin}
                onRetryCount={setRetryCount}
                onScrollBefore={setScrollBefore}
                onWaitImages={setWaitImages}
                onWaitForSelector={setWaitForSelector}
                onStopOnError={setStopOnError}
                onDedupeByUrl={setDedupeByUrl}
                onToggleSettings={() => setSettingsOpen((v) => !v)}
                onAddColumn={() => {
                  setColumnDraft({
                    label: `Column ${columns.length + 1}`,
                    relativeSelector: '',
                    attr: 'text',
                    transformIds: ['trim'],
                  })
                  setColumnOpen(true)
                }}
                onEditColumn={(col) => {
                  setColumnDraft({
                    key: col.key,
                    label: col.label,
                    relativeSelector: col.relativeSelector,
                    attr: col.attr,
                    attributeName: col.attributeName,
                    dataType: col.dataType,
                    transformIds: (col.transforms ?? []).map((tr) => tr.id),
                    transforms: col.transforms,
                  })
                  setColumnOpen(true)
                }}
                onDeleteColumn={(key) => setColumns((prev) => prev.filter((c) => c.key !== key))}
                onDuplicateColumn={(key) =>
                  setColumns((prev) => {
                    const col = prev.find((c) => c.key === key)
                    if (!col) return prev
                    return [...prev, { ...col, key: `${col.key}_copy_${prev.length}`, label: `${col.label} copy`, order: prev.length }]
                  })
                }
                onMoveColumn={(key, dir) =>
                  setColumns((prev) => {
                    const i = prev.findIndex((c) => c.key === key)
                    const j = i + dir
                    if (i < 0 || j < 0 || j >= prev.length) return prev
                    const next = [...prev]
                    const [item] = next.splice(i, 1)
                    next.splice(j, 0, item)
                    return next.map((c, order) => ({ ...c, order }))
                  })
                }
                onToggleColumn={(key) => setColumns((prev) => prev.map((c) => (c.key === key ? { ...c, hidden: !c.hidden } : c)))}
                onStart={() => void runCrawlToggle()}
                onStop={() => void runStop()}
                onCancel={() => void runCancel()}
              />
            </div>
            <div className="relative flex min-h-0 flex-1 flex-col px-3 pb-3">
              <ResultsWorkspace
                rows={displayRows}
                columns={columns}
                hostLabel={host}
                viewMode={viewMode}
                qualityScore={displayRows.length ? quality.score : undefined}
                onViewMode={(modeValue) => {
                  setViewMode(modeValue)
                  void savePrefs({ viewMode: modeValue })
                }}
                onColumnsChange={setColumns}
                onClear={() => {
                  if (!window.confirm('Clear all extracted results?')) return
                  setRows([])
                  setRawRows([])
                }}
                onQuality={() => setQualityOpen(true)}
                onSaveTemplate={() => void saveAsTemplate()}
              />
            </div>
          </div>
        )}

        {workspaceTab === 'templates' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <TemplatesView
              templates={templates}
              activeDomain={host}
              onNew={() => void saveAsTemplate()}
              onRun={(tpl) => void applyTemplate(tpl)}
              onEdit={(tpl) => void applyTemplate(tpl)}
              onRename={(tpl) => {
                const name = window.prompt('Rename template', tpl.name)
                if (!name?.trim()) return
                void upsertTemplate({ ...tpl, name: name.trim() }).then(() => loadTemplates().then(setTemplates))
              }}
              onDelete={(id) => void deleteTemplate(id).then(() => loadTemplates().then(setTemplates))}
              onDuplicate={(id) => void duplicateTemplate(id).then(() => loadTemplates().then(setTemplates))}
              onExport={() => {
                void exportTemplatesJson(templates).then((json) =>
                  downloadBlob(new Blob([json], { type: 'application/json' }), 'scraper-templates.json'),
                )
              }}
              onImport={(file) => {
                void file.text().then(async (text) => {
                  const imported = parseImportedTemplates(text)
                  for (const tpl of imported) {
                    await upsertTemplate({ ...tpl, id: undefined })
                  }
                  setTemplates(await loadTemplates())
                  notify(`Imported ${imported.length} template(s)`)
                })
              }}
            />
          </div>
        )}

        {workspaceTab === 'history' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <HistoryView
              entries={history}
              onClear={() => void clearHistory().then(() => setHistory([]))}
              onView={(entry) => {
                if (entry.columnDefs) setColumns(entry.columnDefs)
                if (entry.rows) setRows(entry.rows)
                setWorkspaceTab('scraper')
              }}
              onReexport={(entry) => {
                if (!entry.rows?.length) return
                const cols = entry.columnDefs?.length ? entry.columnDefs : columns
                downloadBlob(
                  new Blob([exportScrapeCsv(entry.rows, cols)], { type: 'text/csv;charset=utf-8' }),
                  `${entry.domain || 'scrape'}-history.csv`,
                )
                notify(`Exported ${entry.rows.length} stored records as CSV`)
              }}
              onRerun={(entry) => {
                if (entry.columnDefs) setColumns(entry.columnDefs)
                setWorkspaceTab('scraper')
                void runDetect(0)
              }}
              onSaveTemplate={(entry) => {
                if (entry.columnDefs) setColumns(entry.columnDefs)
                void saveAsTemplate(`${entry.domain} ${new Date(entry.timestamp).toLocaleDateString()}`)
              }}
              onDelete={(id) => void deleteHistoryEntry(id).then(() => loadHistory().then(setHistory))}
            />
          </div>
        )}

        {toast && (
          <div className="absolute bottom-3 left-3 right-3 z-30 flex items-center justify-between rounded-xl bg-foreground/90 px-3 py-2 text-xs text-background shadow-lg">
            <span>{toast}</span>
            <Button type="button" size="xs" variant="ghost" className="text-background" onClick={() => setToast(null)}>
              ×
            </Button>
          </div>
        )}
      </div>

      <ColumnDialog
        open={columnOpen}
        draft={columnDraft}
        onOpenChange={setColumnOpen}
        onPick={() => {
          if (tabId != null) void beginPick('column', rowSelector)
        }}
        onSave={(col) => {
          setColumns((prev) => {
            const exists = prev.some((c) => c.key === col.key)
            const next = exists ? prev.map((c) => (c.key === col.key ? { ...c, ...col } : c)) : [...prev, { ...col, order: prev.length }]
            if (tabId && rowSelector) {
              void extractRows(tabId, { ...config, columns: next }).then(({ rows: r, rawRows: raw }) => {
                setRows(r)
                if (raw) setRawRows(raw)
              })
            }
            return next
          })
        }}
      />
      <QualityDialog open={qualityOpen} report={quality} onOpenChange={setQualityOpen} onApply={applyQuality} />
    </ToolPage>
  )
}
