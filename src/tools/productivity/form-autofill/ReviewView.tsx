import { useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  CheckCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  GlobeIcon,
  InboxIcon,
  SearchIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react'

import {
  pageRefFor,
  type FileNotice,
  type FormMemoryState,
  type ReviewCandidate,
  type ReviewEntry,
} from '@/core/form-memory/model'
import {
  approveAllReview,
  approveReview,
  dismissReview,
  dismissReviewValue,
  groupReviewByHost,
  restoreReview,
  type ReviewHostGroup,
  type ReviewPageGroup,
  type ReviewScope,
} from '@/core/form-memory/review'
import { useToast } from '@/shared/components/toast/useToast'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { cn } from '@/shared/utils/cn'
import {
  ReviewAutofillOffPanel,
  ReviewCaptureOffBanner,
  ReviewCaptureOffPanel,
} from './FormAutofillStatusPanel'
import { KIND_ICON, valueKey, valueText } from './fieldDisplay'
import { FormFilePreview } from './FormFilePreview'
import { fileIdsOf } from './filePreviewModel'

const LONG_VALUE_LENGTH = 48

type Update = (mutate: (current: FormMemoryState) => FormMemoryState) => Promise<FormMemoryState>

interface ReviewViewProps {
  state: FormMemoryState | null
  update: Update
  currentUrl: string | undefined
  autofillEnabled: boolean
  learnEnabled: boolean
  onEnableAutofill?: () => void
  onEnableLearn?: () => void
}

function matchesSearch(query: string, values: Array<string | undefined>): boolean {
  return values.some((value) => Boolean(value?.toLocaleLowerCase().includes(query)))
}

function filterReviewGroups(groups: ReviewHostGroup[], rawQuery: string): ReviewHostGroup[] {
  const query = rawQuery.trim().toLocaleLowerCase()
  if (!query) return groups

  return groups.flatMap((group) => {
    const pages = group.pages.flatMap((page) => {
      const pageMatches = matchesSearch(query, [group.host, page.title, page.path, page.url])
      const entries = pageMatches
        ? page.entries
        : page.entries.filter((entry) =>
            matchesSearch(query, [
              entry.field.label,
              entry.field.name,
              entry.field.key,
              entry.field.inputType,
            ]),
          )
      return entries.length > 0 ? [{ ...page, entries }] : []
    })
    return pages.length > 0
      ? [
          {
            ...group,
            pages,
            count: pages.reduce((total, page) => total + page.entries.length, 0),
          },
        ]
      : []
  })
}

/** Values captured from forms wait here until the user keeps one for its page, makes it global or drops it. */
function FileNotices({ notices, update }: { notices: FileNotice[]; update: Update }) {
  const { t } = useTranslation()
  if (notices.length === 0) return null
  const dismissNotices = () => void update((current) => ({ ...current, fileNotices: [] }))
  return (
    <div
      role="status"
      className="mx-3 mt-2 flex shrink-0 items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs dark:bg-amber-950/30"
    >
      <ul className="min-w-0 flex-1 space-y-1">
        {notices.map((notice) => (
          <li key={notice.id} className="break-words">
            <span className="font-medium">{notice.name}</span>{' '}
            <span className="text-muted-foreground">
              {t(
                notice.reason === 'large'
                  ? 'formMemory.files.skippedLarge'
                  : 'formMemory.files.skippedStorage',
              )}
            </span>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="sm" onClick={dismissNotices} className="shrink-0">
        {t('formMemory.files.skippedDismiss')}
      </Button>
    </div>
  )
}

export function ReviewView({
  state,
  update,
  currentUrl,
  autofillEnabled,
  learnEnabled,
  onEnableAutofill,
  onEnableLearn,
}: ReviewViewProps) {
  const { t } = useTranslation()
  const { show } = useToast()
  const currentId = pageRefFor(currentUrl)?.id
  const [query, setQuery] = useState('')
  const groups = useMemo(() => {
    if (!state) return []
    const all = groupReviewByHost(state)
    const current = all.findIndex((group) => group.pages.some((page) => page.pageId === currentId))
    if (current > 0) all.unshift(...all.splice(current, 1))
    return all
  }, [state, currentId])
  const visibleGroups = useMemo(() => filterReviewGroups(groups, query), [groups, query])
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const visibleTotal = visibleGroups.reduce((sum, group) => sum + group.count, 0)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const selectedEntries = visibleGroups
    .flatMap((group) => group.pages.flatMap((page) => page.entries))
    .filter((entry) => selected.has(entry.id))
  const toggleEntry = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const clearSelection = () => setSelected(new Set())

  const saveAll = () => {
    void update((current) => approveAllReview(current, 'page', Date.now()))
    show(t('formMemory.review.savedAll', { count: total }), { variant: 'success' })
  }

  const dismissAll = () => {
    const removed = state ? Object.values(state.review) : []
    void update((current) => dismissReview(current, Object.keys(current.review)))
    show(t('formMemory.review.dismissedAll', { count: removed.length }), {
      variant: 'info',
      undo: () => void update((current) => restoreReview(current, removed)),
    })
  }

  if (!state) return null

  if (!autofillEnabled && onEnableAutofill) {
    return <ReviewAutofillOffPanel onEnable={onEnableAutofill} className="min-h-[12rem]" />
  }

  if (!learnEnabled && onEnableLearn && total === 0) {
    return <ReviewCaptureOffPanel onEnableLearn={onEnableLearn} className="min-h-[12rem]" />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FileNotices notices={state.fileNotices ?? []} update={update} />
      {!learnEnabled && onEnableLearn && total > 0 && (
        <ReviewCaptureOffBanner onEnableLearn={onEnableLearn} className="shrink-0" />
      )}
      <div className="shrink-0 px-3 pb-2">
        {total > 0 && (
          <>
            <div className="relative mt-2">
              <SearchIcon
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <label htmlFor="form-memory-review-search" className="sr-only">
                {t('formMemory.review.search')}
              </label>
              <Input
                id="form-memory-review-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('formMemory.review.searchPlaceholder')}
                className="h-9 pl-8 pr-8 text-[13px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('formMemory.review.clearSearch')}
                  className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <XIcon className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            {query.trim() && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t('formMemory.review.searchResults', { visible: visibleTotal, total })}
              </p>
            )}
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                {t('formMemory.review.summary', { count: total })}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={dismissAll}
                className="text-muted-foreground"
              >
                {t('formMemory.review.dismissAll')}
              </Button>
              <Button size="sm" onClick={saveAll} title={t('formMemory.review.saveAllHint')}>
                <CheckCheckIcon aria-hidden />
                {t('formMemory.review.saveAll')}
              </Button>
            </div>
          </>
        )}
      </div>
      {selectedEntries.length > 0 && (
        <div className="mx-3 mb-2 flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="min-w-0 flex-1 text-xs font-semibold">
            {t('formMemory.review.selected', { count: selectedEntries.length })}
          </p>
          <BulkActions
            entries={selectedEntries}
            update={update}
            label={t('formMemory.review.selected', { count: selectedEntries.length })}
            onDone={clearSelection}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={clearSelection}
            className="text-muted-foreground"
          >
            {t('formMemory.review.clearSelection')}
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
        {visibleGroups.length === 0 ? (
          query.trim() ? (
            <ReviewNoMatch query={query} />
          ) : (
            <ReviewEmpty />
          )
        ) : (
          visibleGroups.map((group, index) => (
            <HostSection
              key={group.host}
              group={group}
              update={update}
              currentId={currentId}
              selected={selected}
              onToggle={toggleEntry}
              defaultOpen={Boolean(query.trim()) || index === 0 || visibleGroups.length <= 3}
            />
          ))
        )}
      </div>
    </div>
  )
}

function ReviewEmpty() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
      <span
        className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary"
        aria-hidden
      >
        <InboxIcon className="size-5" />
      </span>
      <p className="text-sm font-semibold">{t('formMemory.review.emptyTitle')}</p>
      <p className="max-w-72 text-xs leading-relaxed text-muted-foreground">
        {t('formMemory.review.emptyHint')}
      </p>
      <p className="max-w-72 text-[11px] leading-relaxed text-muted-foreground">
        {t('formMemory.review.emptySettings')}
      </p>
    </div>
  )
}

function ReviewNoMatch({ query }: { query: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
      <SearchIcon className="size-5 text-muted-foreground" aria-hidden />
      <p className="text-sm font-semibold">{t('formMemory.review.noMatchTitle')}</p>
      <p className="max-w-72 text-xs leading-relaxed text-muted-foreground">
        {t('formMemory.review.noMatchHint', { query })}
      </p>
    </div>
  )
}

function HostSection({
  group,
  update,
  currentId,
  selected,
  onToggle,
  defaultOpen,
}: {
  group: ReviewHostGroup
  update: Update
  currentId: string | undefined
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  defaultOpen: boolean
}) {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const bodyId = useId()
  const [open, setOpen] = useState(defaultOpen)
  const current = group.pages.some((page) => page.pageId === currentId)
  return (
    <section
      className={cn(
        'overflow-hidden rounded-xl border bg-card shadow-xs',
        current && 'border-primary/40 ring-1 ring-primary/15',
      )}
    >
      <div className="p-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={t(open ? 'formMemory.review.collapseSite' : 'formMemory.review.expandSite', {
            host: group.host,
          })}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-sm font-semibold text-primary uppercase"
          >
            {group.host.replace(/^www\./, '').charAt(0) || '·'}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{group.host}</span>
          {current && (
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {t('formMemory.saved.thisTab')}
            </span>
          )}
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
            {group.count}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={bodyId}
            key="body"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{
              height: 0,
              opacity: 0,
              transition: { duration: reduceMotion ? 0 : 0.15, ease: 'easeIn' },
            }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t px-2.5 pt-2.5 pb-3">
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5">
                <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-muted-foreground">
                  {t('formMemory.review.allOnSite')}
                </p>
                <BulkActions
                  entries={group.pages.flatMap((page) => page.entries)}
                  update={update}
                  label={t('formMemory.review.allOnSite')}
                />
              </div>
              {group.pages.map((page) => (
                <PageReview
                  key={page.pageId}
                  page={page}
                  update={update}
                  selected={selected}
                  onToggle={onToggle}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function PageReview({
  page,
  update,
  selected,
  onToggle,
}: {
  page: ReviewPageGroup
  update: Update
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div>
      <div className="flex items-start gap-2 border-l-2 border-primary/40 pl-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium" title={page.title}>
            {page.title}
          </p>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={page.url}>
            {page.path}
          </p>
        </div>
        {/^https?:\/\//.test(page.url) && (
          <a
            href={page.url}
            target="_blank"
            rel="noreferrer"
            title={page.url}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('formMemory.review.more')}
            <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        )}
        <BulkActions entries={page.entries} update={update} label={page.title} />
      </div>
      <ul className="mt-2 divide-y overflow-hidden rounded-lg border bg-background">
        {page.entries.map((entry) => (
          <ReviewItem
            key={entry.id}
            entry={entry}
            update={update}
            selected={selected.has(entry.id)}
            onToggle={() => onToggle(entry.id)}
          />
        ))}
      </ul>
    </div>
  )
}

function ReviewItemSummary({
  Icon,
  label,
  valueText,
  valueCount,
}: {
  Icon: LucideIcon
  label: string
  valueText: string
  valueCount: number
}) {
  const { t } = useTranslation()
  return (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="max-w-[45%] shrink-0 truncate text-xs font-medium" title={label}>
          {label}
        </span>
        {valueText && (
          <span
            className="min-w-0 flex-1 truncate rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-foreground"
            title={valueText}
          >
            {valueText}
          </span>
        )}
        {valueCount > 1 && (
          <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] leading-4 font-semibold text-muted-foreground tabular-nums">
            {t('formMemory.review.values', { count: valueCount })}
          </span>
        )}
      </span>
    </>
  )
}

function candidateText(candidate: ReviewCandidate, checked: string, unchecked: string): string {
  if (typeof candidate.value === 'boolean') return candidate.value ? checked : unchecked
  return valueText(candidate)
}

function approveEntries(
  state: FormMemoryState,
  entries: ReviewEntry[],
  scope: ReviewScope,
  now: number,
): FormMemoryState {
  return entries.reduce((next, entry) => approveReview(next, entry.id, 0, scope, now), state)
}

function BulkActions({
  entries,
  update,
  label,
  onDone,
}: {
  entries: ReviewEntry[]
  update: Update
  label: string
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const { show } = useToast()
  const count = entries.length
  if (count === 0) return null

  const keep = (scope: ReviewScope) => {
    const now = Date.now()
    void update((state) => approveEntries(state, entries, scope, now))
    show(
      t(scope === 'global' ? 'formMemory.review.globalAll' : 'formMemory.review.savedAll', {
        count,
      }),
      {
        variant: 'success',
      },
    )
    onDone?.()
  }

  const reject = () => {
    void update((state) =>
      dismissReview(
        state,
        entries.map((entry) => entry.id),
      ),
    )
    show(t('formMemory.review.dismissedAll', { count }), {
      variant: 'info',
      undo: () => void update((state) => restoreReview(state, entries)),
    })
    onDone?.()
  }

  return (
    <div role="group" aria-label={label} className="flex shrink-0 items-center gap-0.5">
      <RowAction label={t('formMemory.review.bulk.savePage')} onClick={() => keep('page')}>
        <CheckIcon className="size-4" aria-hidden />
      </RowAction>
      <RowAction label={t('formMemory.review.bulk.global')} onClick={() => keep('global')}>
        <GlobeIcon className="size-4" aria-hidden />
      </RowAction>
      <RowAction label={t('formMemory.review.bulk.reject')} onClick={reject} destructive>
        <XIcon className="size-4" aria-hidden />
      </RowAction>
    </div>
  )
}

function RowAction({
  label,
  onClick,
  destructive = false,
  children,
}: {
  label: string
  onClick: () => void
  destructive?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-70 transition-colors group-hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        destructive
          ? 'hover:bg-destructive/10 hover:text-destructive'
          : 'hover:bg-accent hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function ReviewItem({
  entry,
  update,
  selected,
  onToggle,
}: {
  entry: ReviewEntry
  update: Update
  selected: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation()
  const { show } = useToast()
  const radioGroupName = useId()
  const contentId = useId()
  const [isOpen, setIsOpen] = useState(true)
  const [picked, setPicked] = useState<string | null>(null)
  const found = entry.values.findIndex((candidate) => valueKey(candidate.value) === picked)
  const index = found === -1 ? 0 : found
  const Icon = KIND_ICON[entry.field.kind]
  const label = entry.field.label
  const checked = t('formMemory.saved.checked')
  const unchecked = t('formMemory.saved.unchecked')
  const hasChoices = entry.values.length > 1
  const [expandedValues, setExpandedValues] = useState<ReadonlySet<number>>(() => new Set())
  const selectedCandidate = entry.values[index]
  const selectedText = selectedCandidate ? candidateText(selectedCandidate, checked, unchecked) : ''
  const toggleExpandedValue = (position: number) =>
    setExpandedValues((current) => {
      const next = new Set(current)
      if (next.has(position)) next.delete(position)
      else next.add(position)
      return next
    })

  const approve = (scope: ReviewScope) => {
    void update((state) => approveReview(state, entry.id, index, scope, Date.now()))
    show(
      t(scope === 'global' ? 'formMemory.review.savedGlobal' : 'formMemory.review.savedPage', {
        label,
      }),
      { variant: 'success' },
    )
  }

  const dismiss = () => {
    void update((state) => dismissReview(state, [entry.id]))
    show(t('formMemory.review.dismissed', { label }), {
      variant: 'info',
      undo: () => void update((state) => restoreReview(state, [entry])),
    })
  }

  return (
    <li className="group">
      <div
        className={cn(
          'flex min-h-[54px] items-center gap-2 px-2.5 py-2 transition-colors',
          isOpen ? 'bg-muted/40' : 'hover:bg-accent/50',
          selected && 'bg-primary/5',
        )}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          aria-label={t('formMemory.review.select', { label })}
          className="size-4 shrink-0 cursor-pointer accent-primary"
        />
        {hasChoices ? (
          <button
            type="button"
            onClick={() => setIsOpen((open) => !open)}
            aria-expanded={isOpen}
            aria-controls={contentId}
            aria-label={t(isOpen ? 'formMemory.review.collapse' : 'formMemory.review.expand', {
              label,
            })}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ReviewItemSummary
              Icon={Icon}
              label={label}
              valueText={selectedText}
              valueCount={entry.values.length}
            />
            <ChevronDownIcon
              aria-hidden
              className={cn(
                'size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                isOpen && 'rotate-180',
              )}
            />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <ReviewItemSummary
                Icon={Icon}
                label={label}
                valueText={selectedText}
                valueCount={1}
              />
            </div>
            <div role="group" aria-label={label} className="flex shrink-0 items-center gap-0.5">
              <RowAction
                label={t('formMemory.review.bulk.savePage')}
                onClick={() => approve('page')}
              >
                <CheckIcon className="size-4" aria-hidden />
              </RowAction>
              <RowAction
                label={t('formMemory.review.bulk.global')}
                onClick={() => approve('global')}
              >
                <GlobeIcon className="size-4" aria-hidden />
              </RowAction>
              <RowAction label={t('formMemory.review.bulk.reject')} onClick={dismiss} destructive>
                <XIcon className="size-4" aria-hidden />
              </RowAction>
            </div>
          </>
        )}
      </div>
      {hasChoices && isOpen && (
        <div id={contentId} className="overflow-hidden">
          <div className="space-y-2.5 border-t bg-muted/30 px-2.5 py-2.5 pl-[3.25rem]">
            <div
              role="radiogroup"
              aria-label={t('formMemory.review.pick', { label })}
              className="space-y-1"
            >
              {entry.values.map((candidate, position) => {
                const selected = position === index
                const text = candidateText(candidate, checked, unchecked)
                const isLong = text.length > LONG_VALUE_LENGTH
                const expanded = expandedValues.has(position)
                return (
                  <div
                    key={valueKey(candidate.value)}
                    className={cn(
                      'group/value flex min-h-9 items-center gap-1 rounded-md border pr-1 transition-colors',
                      selected
                        ? 'border-primary/40 bg-primary/10'
                        : 'border-transparent bg-background hover:bg-accent/60',
                    )}
                  >
                    <label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1">
                      <input
                        type="radio"
                        name={radioGroupName}
                        checked={selected}
                        onChange={() => setPicked(valueKey(candidate.value))}
                        className="size-4 shrink-0 accent-primary"
                      />
                      <span
                        className={cn(
                          'min-w-0 flex-1 text-xs font-medium',
                          isLong && !expanded ? 'truncate' : 'break-words whitespace-pre-wrap',
                        )}
                        title={text}
                      >
                        {text}
                      </span>
                      {candidate.count > 1 && (
                        <span
                          className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] leading-4 font-semibold text-muted-foreground tabular-nums"
                          title={t('formMemory.review.times', { count: candidate.count })}
                        >
                          ×{candidate.count}
                        </span>
                      )}
                    </label>
                    {isLong && (
                      <button
                        type="button"
                        onClick={() => toggleExpandedValue(position)}
                        aria-expanded={expanded}
                        aria-label={t(
                          expanded ? 'formMemory.review.showLess' : 'formMemory.review.showFull',
                        )}
                        title={t(
                          expanded ? 'formMemory.review.showLess' : 'formMemory.review.showFull',
                        )}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ChevronDownIcon
                          aria-hidden
                          className={cn(
                            'size-3.5 transition-transform duration-200 motion-reduce:transition-none',
                            expanded && 'rotate-180',
                          )}
                        />
                      </button>
                    )}
                    {entry.values.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          void update((state) => dismissReviewValue(state, entry.id, position))
                        }
                        aria-label={t('formMemory.review.removeValue', { value: text })}
                        title={t('formMemory.review.removeValue', { value: text })}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <XIcon className="size-3.5" aria-hidden />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {entry.field.kind === 'file' && (
              <FormFilePreview ids={fileIdsOf(entry.values[index]?.value)} />
            )}
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="shrink-0 font-medium">{t('formMemory.review.fieldKey')}</span>
              <span className="min-w-0 truncate font-mono" title={entry.field.key}>
                {entry.field.key}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => approve('page')}>
                <CheckIcon aria-hidden />
                {t('formMemory.review.savePage')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => approve('global')}
                title={t('formMemory.review.saveGlobalHint')}
              >
                <GlobeIcon aria-hidden />
                {t('formMemory.review.saveGlobal')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={dismiss}
                className="ml-auto text-muted-foreground"
              >
                {t('formMemory.review.dismiss')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}
