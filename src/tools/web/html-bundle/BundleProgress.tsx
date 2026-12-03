import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronDownIcon,
  FileArchiveIcon,
  FileCodeIcon,
  FileTextIcon,
  ImageIcon,
  SquareIcon,
} from 'lucide-react'

import {
  overallPercent,
  phasesFor,
  type BundleMode,
  type BundleProgressEvent,
  type FetchedPageRef,
} from '@/core/htmlBundleJob'
import type { CrawlProgress } from '@/core/engines/htmlArchive/crawl'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import './i18n'

interface BundleProgressProps {
  active: boolean
  pageCount: number
  progress: BundleProgressEvent | null
  startedAt?: number
  mode?: BundleMode
  runsInBackground?: boolean
  stopRequested?: boolean
  compact?: boolean
  pages?: FetchedPageRef[]
  onStop?: () => void
  onCancel?: () => void
}

function pathOf(url: string) {
  try {
    const { pathname, search } = new URL(url)
    return `${pathname}${search}`
  } catch {
    return url
  }
}

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
      className="relative h-1.5 overflow-hidden rounded-full bg-muted"
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

export function BundleProgress({
  active,
  pageCount,
  progress,
  startedAt,
  mode = 'links',
  runsInBackground = false,
  stopRequested = false,
  compact = false,
  pages,
  onStop,
  onCancel,
}: BundleProgressProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (active) setOpen(false)
  }, [active, startedAt])
  if (!active) return null
  const phases = phasesFor(mode)
  const percent = overallPercent(progress, mode)
  const phaseIndex = progress ? Math.max(0, phases.findIndex((item) => item.id === progress.phase)) : 0
  const crawl = progress?.crawl
  const crawling = mode === 'crawl' && (!progress || progress.phase === 'crawl')
  const scanning = mode === 'scan'
  const title = scanning
    ? t('htmlBundle.fetchingTitle', { done: progress?.done ?? 0, total: progress?.total || pageCount })
    : mode === 'crawl'
      ? t('htmlBundle.crawl.title', { count: crawl?.saved ?? pageCount })
      : t('htmlBundle.preparing', { count: pageCount })
  const collapsedTitle = t(phases[phaseIndex]?.label ?? 'htmlBundle.phaseStarting')
  const detail = progressDetail(progress, stopRequested, mode, t)

  if (compact) {
    return (
      <section className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="min-w-0 truncate text-[11px] font-semibold">{collapsedTitle}</p>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-primary">{percent}%</span>
        </div>
        <ProgressBar percent={percent} label={title} />
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <button
        type="button"
        className="flex w-full flex-col gap-2 text-left"
        aria-expanded={open}
        aria-label={open ? t('htmlBundle.collapseProgress') : t('htmlBundle.expandProgress')}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="flex items-start gap-2.5">
          {open ? (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileArchiveIcon className="size-4" aria-hidden />
            </span>
          ) : null}
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] leading-5 font-semibold">{open ? title : collapsedTitle}</span>
            {open ? <span className="block text-[11px] leading-4 text-muted-foreground">{detail}</span> : null}
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-primary">{percent}%</span>
          <ChevronDownIcon
            className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </span>
        <ProgressBar percent={percent} label={title} />
      </button>
      {open ? (
        <ExpandedBody
          phases={phases}
          phaseIndex={phaseIndex}
          percent={percent}
          crawl={mode === 'crawl' ? crawl : undefined}
          crawling={crawling}
          scanning={scanning}
          pages={pages}
          current={progress?.current}
          startedAt={startedAt}
          runsInBackground={runsInBackground}
          stopRequested={stopRequested}
          onStop={onStop}
          onCancel={onCancel}
        />
      ) : null}
    </section>
  )
}

function progressDetail(
  progress: BundleProgressEvent | null,
  stopRequested: boolean,
  mode: BundleMode,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (!progress) return t('htmlBundle.phaseStarting')
  const counts = { done: progress.done, total: progress.total }
  if (mode === 'scan') {
    return progress.current ? t('htmlBundle.detailFetch', { name: pathOf(progress.current) }) : t('htmlBundle.phaseStarting')
  }
  switch (progress.phase) {
    case 'crawl':
      return stopRequested
        ? t('htmlBundle.crawl.stopping')
        : t('htmlBundle.crawl.detailCrawl', { depth: progress.crawl?.depth ?? 0, queued: progress.crawl?.queued ?? 0 })
    case 'pages':
      return progress.current
        ? t('htmlBundle.detailPagesNamed', { ...counts, name: pathOf(progress.current) })
        : t('htmlBundle.detailPages', counts)
    case 'assets':
      if (progress.total <= 0) return t('htmlBundle.detailAssetsScan')
      return progress.current
        ? t('htmlBundle.detailAssetsNamed', { ...counts, name: pathOf(progress.current) })
        : t('htmlBundle.detailAssets', counts)
    case 'zip':
      return t('htmlBundle.detailZip')
    case 'transfer':
      return t('htmlBundle.detailTransfer')
  }
}

function ExpandedBody({
  phases,
  phaseIndex,
  percent,
  crawl,
  crawling,
  scanning,
  pages,
  current,
  startedAt,
  runsInBackground,
  stopRequested,
  onStop,
  onCancel,
}: {
  phases: ReturnType<typeof phasesFor>
  phaseIndex: number
  percent: number
  crawl?: CrawlProgress
  crawling: boolean
  scanning: boolean
  pages?: FetchedPageRef[]
  current?: string
  startedAt?: number
  runsInBackground: boolean
  stopRequested: boolean
  onStop?: () => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <ol className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-4">
        {phases.map((phase, index) => {
          const currentPhase = index === phaseIndex
          const done = index < phaseIndex
          return (
            <li key={phase.id} className="flex items-center gap-1.5">
              {index > 0 && (
                <span className="text-muted-foreground/40" aria-hidden>
                  ›
                </span>
              )}
              <span
                className={
                  currentPhase
                    ? 'font-semibold text-primary'
                    : done
                      ? 'text-muted-foreground'
                      : 'text-muted-foreground/60'
                }
              >
                {t(phase.label)}
              </span>
            </li>
          )
        })}
        <li className="ml-auto text-[11px] font-semibold tabular-nums text-muted-foreground">{percent}%</li>
      </ol>
      {crawl ? <CrawlCounters crawl={crawl} live={crawling} /> : null}
      {pages && pages.length > 0 ? <FetchedPageStream pages={pages} current={current} /> : null}
      {startedAt ? <Elapsed startedAt={startedAt} estimate={!scanning} /> : null}
      <p className="text-[11px] leading-4 text-muted-foreground">
        {scanning
          ? t('htmlBundle.fetchingHint')
          : runsInBackground
            ? t('htmlBundle.backgroundHint')
            : t('htmlBundle.keepOpenHint')}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {crawling && onStop ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={onStop}
            disabled={stopRequested}
            title={t('htmlBundle.crawl.stopTitle')}
          >
            <SquareIcon className="size-3 fill-current" aria-hidden />
            {t('htmlBundle.crawl.stop')}
          </Button>
        ) : null}
        {onCancel ? (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={onCancel}>
            {t('htmlBundle.cancel')}
          </Button>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground" aria-hidden>
          <FileTextIcon className="size-3.5" />
          <FileCodeIcon className="size-3.5" />
          <ImageIcon className="size-3.5" />
        </span>
      </div>
    </>
  )
}

function Elapsed({ startedAt, estimate }: { startedAt: number; estimate: boolean }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000))
  return (
    <p className="flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
      <span>{t('htmlBundle.elapsed', { time: `${seconds}s` })}</span>
      {estimate ? <span>{t('htmlBundle.estimating')}</span> : null}
    </p>
  )
}

function FetchedPageStream({ pages, current }: { pages: FetchedPageRef[]; current?: string }) {
  const { t } = useTranslation()
  const latest = pages.slice(-8).reverse()
  return (
    <ul className="max-h-28 overflow-y-auto rounded-md border bg-background/70 px-2 py-1.5">
      {latest.map((page) => {
        const live = page.url === current
        return (
          <li
            key={page.url}
            className={cn(
              'truncate font-mono text-[10px] leading-4',
              live ? 'font-semibold text-primary' : 'text-muted-foreground',
            )}
            title={page.url}
          >
            {live ? `${t('htmlBundle.crawl.now')} · ${page.name}` : page.name}
          </li>
        )
      })}
    </ul>
  )
}

function CrawlCounters({ crawl, live }: { crawl: CrawlProgress; live: boolean }) {
  const { t } = useTranslation()
  const items = [
    { id: 'found', label: t('htmlBundle.crawl.found'), value: crawl.found },
    { id: 'saved', label: t('htmlBundle.crawl.saved'), value: crawl.saved, strong: true },
    { id: 'queued', label: t('htmlBundle.crawl.queued'), value: crawl.queued },
    { id: 'skipped', label: t('htmlBundle.crawl.skipped'), value: crawl.skipped + crawl.failed },
  ]
  return (
    <div className="space-y-1.5">
      <dl className="grid grid-cols-2 gap-1 @[340px]:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex min-w-0 items-baseline justify-between gap-1.5 rounded-md bg-background/70 px-2 py-1 @[340px]:flex-col @[340px]:items-start @[340px]:gap-0"
          >
            <dt className="truncate text-[10px] text-muted-foreground">{item.label}</dt>
            <dd className={cn('text-xs font-semibold tabular-nums', item.strong && 'text-primary')}>{item.value}</dd>
          </div>
        ))}
      </dl>
      {live && crawl.current ? (
        <p className="flex min-w-0 items-center gap-1.5 text-[10px] text-muted-foreground">
          <span className="shrink-0 font-semibold tracking-wide uppercase">{t('htmlBundle.crawl.now')}</span>
          <span className="truncate font-mono" title={crawl.current}>
            {pathOf(crawl.current)}
          </span>
        </p>
      ) : null}
    </div>
  )
}
