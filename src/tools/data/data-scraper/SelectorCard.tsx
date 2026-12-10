import { ChevronDownIcon, CodeIcon, CrosshairIcon, GripVerticalIcon, PlayIcon, PlusIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ScrapeColumn, ScrapePaginationMode } from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { cn } from '@/shared/utils/cn'

interface Props {
  rowSelector: string
  matchCount: number | null
  selectorError: string | null
  nextSelector: string
  urlPattern: string
  mode: ScrapePaginationMode
  maxPages: number
  maxRows: number
  delayMin: number
  delayMax: number
  maxWait: number
  maxDurationMin: number
  retryCount: number
  scrollBefore: boolean
  waitImages: boolean
  waitForSelector: string
  stopOnError: boolean
  dedupeByUrl: boolean
  columns: ScrapeColumn[]
  settingsOpen: boolean
  crawling: boolean
  canStart: boolean
  phaseLabel: string
  phaseTone?: 'idle' | 'run' | 'pause' | 'error' | 'done'
  metrics: string
  extractLabel: string
  onRowSelector: (v: string) => void
  onTestRow: () => void
  onPickRows: () => void
  onNextSelector: (v: string) => void
  onPickNext: () => void
  onUrlPattern: (v: string) => void
  onMode: (v: ScrapePaginationMode) => void
  onMaxPages: (v: number) => void
  onMaxRows: (v: number) => void
  onDelayMin: (v: number) => void
  onDelayMax: (v: number) => void
  onMaxWait: (v: number) => void
  onMaxDurationMin: (v: number) => void
  onRetryCount: (v: number) => void
  onScrollBefore: (v: boolean) => void
  onWaitImages: (v: boolean) => void
  onWaitForSelector: (v: string) => void
  onStopOnError: (v: boolean) => void
  onDedupeByUrl: (v: boolean) => void
  onToggleSettings: () => void
  onAddColumn: () => void
  onEditColumn: (col: ScrapeColumn) => void
  onDeleteColumn: (key: string) => void
  onDuplicateColumn: (key: string) => void
  onMoveColumn: (key: string, dir: -1 | 1) => void
  onToggleColumn: (key: string) => void
  onStart: () => void
  onStop: () => void
  onCancel: () => void
}

function iconFor(col: ScrapeColumn) {
  if (col.attr === 'src' || col.dataType === 'image') return 'image'
  if (col.attr === 'href' || col.dataType === 'url') return 'link'
  if (col.dataType === 'number') return 'num'
  return 'text'
}

export function SelectorCard(props: Props) {
  const { t } = useTranslation()
  const needsNext = props.mode === 'click' || props.mode === 'loadMore'
  const needsUrl = props.mode === 'urlPattern'

  return (
    <section className="space-y-2.5 rounded-xl border bg-card p-3 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <CodeIcon className="size-3" />
          Selectors & target
        </span>
        <Button type="button" variant="ghost" size="xs" className="text-orange-600" onClick={props.onToggleSettings}>
          {t('dataScraper.settings')}
          <ChevronDownIcon className={cn('size-3 transition-transform', props.settingsOpen && 'rotate-180')} />
        </Button>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <Label className="text-[11px]">
            {t('dataScraper.rowSelector')}
            {props.matchCount != null && !props.selectorError && (
              <span className="ml-1 rounded bg-emerald-50 px-1 font-mono text-[10px] text-emerald-700">
                {props.matchCount} {t('dataScraper.elementsFound')}
              </span>
            )}
            {props.selectorError && (
              <span className="ml-1 text-[10px] text-destructive">{props.selectorError}</span>
            )}
          </Label>
        </div>
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Input
              className="h-8 pr-8 font-mono text-xs"
              value={props.rowSelector}
              onChange={(e) => props.onRowSelector(e.target.value)}
            />
            <button
              type="button"
              className="absolute top-1.5 right-2 text-muted-foreground hover:text-foreground"
              title={t('dataScraper.testSelector')}
              onClick={props.onTestRow}
            >
              <PlayIcon className="size-3" />
            </button>
          </div>
          <Button type="button" size="xs" variant="secondary" onClick={props.onPickRows}>
            <CrosshairIcon className="size-3.5 text-orange-600" />
            Pick
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[11px]">{t('dataScraper.pagination')}</Label>
          <Select value={props.mode} onValueChange={(v) => props.onMode(v as ScrapePaginationMode)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('dataScraper.modeNone')}</SelectItem>
              <SelectItem value="click">{t('dataScraper.modeClick')}</SelectItem>
              <SelectItem value="numbered">{t('dataScraper.modeNumbered')}</SelectItem>
              <SelectItem value="scroll">{t('dataScraper.modeScroll')}</SelectItem>
              <SelectItem value="loadMore">{t('dataScraper.modeLoadMore')}</SelectItem>
              <SelectItem value="urlPattern">{t('dataScraper.modeUrl')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[11px]">{t('dataScraper.maxPages')}</Label>
          <Input
            type="number"
            min={1}
            max={500}
            className="h-8 text-xs"
            value={props.maxPages}
            onChange={(e) => props.onMaxPages(Number(e.target.value) || 1)}
          />
        </div>
      </div>

      {needsNext && (
        <div className="space-y-1">
          <Label className="text-[11px]">{t('dataScraper.nextSelector')}</Label>
          <div className="flex gap-1.5">
            <Input
              className="h-8 font-mono text-xs"
              value={props.nextSelector}
              onChange={(e) => props.onNextSelector(e.target.value)}
            />
            <Button type="button" size="xs" variant="outline" onClick={props.onPickNext}>
              Pick
            </Button>
          </div>
        </div>
      )}
      {needsUrl && (
        <div className="space-y-1">
          <Label className="text-[11px]">{t('dataScraper.urlPattern')}</Label>
          <Input
            className="h-8 font-mono text-xs"
            placeholder="https://example.com/list?page={page}"
            value={props.urlPattern}
            onChange={(e) => props.onUrlPattern(e.target.value)}
          />
        </div>
      )}

      {props.settingsOpen && (
        <div className="space-y-3 border-t pt-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium">
                {t('dataScraper.activeColumns')} ({props.columns.filter((c) => !c.hidden).length})
              </span>
              <Button type="button" variant="ghost" size="xs" className="text-orange-600" onClick={props.onAddColumn}>
                <PlusIcon className="size-3" />
                {t('dataScraper.addColumn')}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {props.columns.map((col, index) => (
                <span
                  key={col.key}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-1 text-[11px]',
                    col.hidden && 'opacity-50',
                  )}
                >
                  <button type="button" title="Move left" disabled={index === 0} onClick={() => props.onMoveColumn(col.key, -1)}>
                    <GripVerticalIcon className="size-3 text-muted-foreground/50" />
                  </button>
                  <button type="button" className="font-medium" onClick={() => props.onEditColumn(col)}>
                    {col.label}
                    <span className="ml-1 text-[9px] text-muted-foreground">{iconFor(col)}</span>
                  </button>
                  <button type="button" className="text-[9px] text-muted-foreground" onClick={() => props.onToggleColumn(col.key)}>
                    {col.hidden ? 'show' : 'hide'}
                  </button>
                  <button type="button" className="text-[9px] text-muted-foreground" onClick={() => props.onDuplicateColumn(col.key)}>
                    copy
                  </button>
                  <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => props.onDeleteColumn(col.key)}>
                    <XIcon className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border bg-muted/30 p-2.5">
            <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              {t('dataScraper.throttling')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <Label className="text-[10px]">{t('dataScraper.delayMin')}</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.delayMin} onChange={(e) => props.onDelayMin(Number(e.target.value))} />
              </div>
              <div>
                <Label className="text-[10px]">{t('dataScraper.delayMax')}</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.delayMax} onChange={(e) => props.onDelayMax(Number(e.target.value))} />
              </div>
              <div>
                <Label className="text-[10px]">{t('dataScraper.timeout')}</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.maxWait} onChange={(e) => props.onMaxWait(Number(e.target.value))} />
              </div>
              <div>
                <Label className="text-[10px]">{t('dataScraper.maxRows')}</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.maxRows} onChange={(e) => props.onMaxRows(Number(e.target.value) || 1)} />
              </div>
              <div>
                <Label className="text-[10px]">Max minutes</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.maxDurationMin} onChange={(e) => props.onMaxDurationMin(Number(e.target.value) || 1)} />
              </div>
              <div>
                <Label className="text-[10px]">Retries</Label>
                <Input type="number" className="h-7 font-mono text-[10px]" value={props.retryCount} onChange={(e) => props.onRetryCount(Number(e.target.value) || 0)} />
              </div>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={props.scrollBefore} onChange={(e) => props.onScrollBefore(e.target.checked)} />
                {t('dataScraper.autoScroll')}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={props.dedupeByUrl} onChange={(e) => props.onDedupeByUrl(e.target.checked)} />
                {t('dataScraper.dedupeUrl')}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={props.waitImages} onChange={(e) => props.onWaitImages(e.target.checked)} />
                {t('dataScraper.waitImages')}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={props.stopOnError} onChange={(e) => props.onStopOnError(e.target.checked)} />
                {t('dataScraper.stopOnError')}
              </label>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">{t('dataScraper.waitForSelector')}</Label>
              <Input
                className="h-7 font-mono text-[10px]"
                placeholder="Optional CSS after page change"
                value={props.waitForSelector}
                onChange={(e) => props.onWaitForSelector(e.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            disabled={!props.canStart && !props.crawling}
            className={props.crawling ? 'bg-amber-600 hover:bg-amber-700' : 'bg-orange-600 hover:bg-orange-700'}
            onClick={props.onStart}
          >
            {props.extractLabel}
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={!props.crawling} onClick={props.onStop}>
            {t('dataScraper.stop')}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={!props.crawling} onClick={props.onCancel}>
            {t('dataScraper.cancel')}
          </Button>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-muted/30 px-2 py-1.5">
          <div
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
              props.phaseTone === 'run' &&
                'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
              props.phaseTone === 'pause' &&
                'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
              props.phaseTone === 'error' && 'border-destructive/40 bg-destructive/10 text-destructive',
              (props.phaseTone === 'done' || props.phaseTone === 'idle' || !props.phaseTone) &&
                'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
            )}
          >
            <span
              className={cn(
                'size-2 rounded-full',
                props.phaseTone === 'run' && 'bg-amber-500',
                props.phaseTone === 'pause' && 'bg-slate-400',
                props.phaseTone === 'error' && 'bg-destructive',
                (props.phaseTone === 'done' || props.phaseTone === 'idle' || !props.phaseTone) && 'bg-emerald-500',
              )}
            />
            {props.phaseLabel}
          </div>
          <div className="min-w-0 truncate text-right font-mono text-[10px] text-muted-foreground">
            {props.metrics}
          </div>
        </div>
      </div>
    </section>
  )
}
