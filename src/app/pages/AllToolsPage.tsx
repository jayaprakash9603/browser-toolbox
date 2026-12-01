import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import {
  ChevronDownIcon,
  ClockIcon,
  LayoutGridIcon,
  SearchXIcon,
  StarIcon,
} from 'lucide-react'

import { useRememberedState, useScrollMemory } from '@/app/navigationMemory'
import { CatalogFilterChips } from '@/app/pages/all-tools/CatalogFilterChips'
import { CategoryViewerHost } from '@/app/pages/all-tools/CategoryViewerHost'
import {
  catalogLetters,
  groupCatalog,
  letterSectionId,
  type CatalogSortMode,
  type CatalogViewMode,
} from '@/app/pages/all-tools/groupCatalog'
import { ToolRow } from '@/app/pages/all-tools/ToolRow'
import { ALL_CATALOG as ALL, useToolCatalog } from '@/app/pages/all-tools/useToolCatalog'
import { BackButton } from '@/shared/components/BackButton'
import { Button } from '@/shared/components/ui/button'
import { SearchInput } from '@/shared/components/SearchInput'
import { useFavorites } from '@/shared/hooks/useFavorites'
import { useRecentTools } from '@/shared/hooks/useRecentTools'
import { cn } from '@/shared/utils/cn'

import '@/app/pages/all-tools/all-tools.css'

const EASE = [0.22, 1, 0.36, 1] as const
const VIEW_MODES: CatalogViewMode[] = ['az', 'categories', 'compact']
const VIEW_LABEL: Record<CatalogViewMode, 'allTools.view.az' | 'allTools.view.categories' | 'allTools.view.compact'> = {
  az: 'allTools.view.az',
  categories: 'allTools.view.categories',
  compact: 'allTools.view.compact',
}

export default function AllToolsPage() {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [query, setQuery] = useRememberedState('allTools.query', '')
  const [filter, setFilter] = useRememberedState<string>('allTools.filter', ALL)
  const [viewMode, setViewMode] = useRememberedState<CatalogViewMode>('allTools.view', 'az')
  const [sortMode, setSortMode] = useRememberedState<CatalogSortMode>('allTools.sort', 'az')
  const [onlyFavorites, setOnlyFavorites] = useRememberedState('allTools.favorites', false)
  const [onlyRecent, setOnlyRecent] = useRememberedState('allTools.recent', false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const memoryRef = useScrollMemory<HTMLDivElement>()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const { categories, rows, sections } = useToolCatalog()
  const { favorites, toggle } = useFavorites()
  const { recent } = useRecentTools()

  const favoriteSet = useMemo(() => new Set(favorites), [favorites])
  const recentIds = useMemo(() => recent.map((entry) => entry.toolId), [recent])
  const recentSet = useMemo(() => new Set(recentIds), [recentIds])
  const categoryOrder = useMemo(() => categories.map((entry) => entry.category.id), [categories])

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter !== ALL && row.categoryId !== filter) return false
      if (onlyFavorites && !favoriteSet.has(row.tool.id)) return false
      if (onlyRecent && !recentSet.has(row.tool.id)) return false
      if (search && !row.haystack.includes(search)) return false
      return true
    })
  }, [rows, filter, onlyFavorites, onlyRecent, query, favoriteSet, recentSet])

  const groups = useMemo(
    () => groupCatalog(visible, viewMode, sortMode, recentIds, categoryOrder),
    [visible, viewMode, sortMode, recentIds, categoryOrder],
  )
  const allLetters = useMemo(() => catalogLetters(rows), [rows])
  const visibleLetters = useMemo(
    () => new Set(groups.filter((group) => group.kind === 'letter').map((group) => group.id)),
    [groups],
  )
  const compact = viewMode === 'compact'
  const filtered =
    filter !== ALL || onlyFavorites || onlyRecent || query.trim().length > 0 || visible.length !== rows.length
  const showJump = groups.some((group) => group.kind === 'letter')

  const scrollTo = (id: string) => {
    const node = scrollerRef.current?.querySelector(`#${CSS.escape(id)}`)
    node?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  const resetFilters = () => {
    setQuery('')
    setFilter(ALL)
    setOnlyFavorites(false)
    setOnlyRecent(false)
    setSortMode('az')
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={(node) => {
          scrollerRef.current = node
          memoryRef(node)
        }}
        className="scrollbar-styled @container h-full overflow-x-clip overflow-y-auto px-[var(--density-page-pad)] pt-2 pb-8"
      >
        <div id="catalog-top" className="mx-auto flex max-w-5xl flex-col">
          <div className="flex flex-col gap-3 pb-3">
            <div className="flex flex-col gap-3 @[640px]:flex-row @[640px]:items-start @[640px]:justify-between">
              <div className="flex min-w-0 items-start gap-2.5">
                <BackButton to="/" className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-semibold tracking-tight text-pretty">{t('allTools.title')}</h1>
                    <span className="rounded-full border bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                      {t('allTools.toolsBadge', { count: rows.length })}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground text-pretty">
                    {t('allTools.heroBody', { count: rows.length, categories: categories.length })}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label={t('allTools.viewMode')}
                  className="inline-flex flex-wrap items-center rounded-md border bg-muted p-1"
                >
                  {VIEW_MODES.map((mode) => {
                    const active = viewMode === mode
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setViewMode(mode)
                          if (mode !== 'categories' && sortMode === 'category') setSortMode('az')
                        }}
                        className={cn(
                          'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {t(VIEW_LABEL[mode])}
                      </button>
                    )
                  })}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewerOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={viewerOpen}
                  className="gap-1.5"
                >
                  <LayoutGridIcon className="size-3.5" aria-hidden />
                  {t('allTools.categoryDeck')}
                </Button>
              </div>
            </div>
          </div>

          <div className="catalog-toolbar">
            <div className="flex flex-col gap-3">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder={t('allTools.searchHint', { count: rows.length })}
                ariaLabel={t('allTools.search')}
                shortcut="/"
              />

              <div className="flex flex-col gap-2 @[720px]:flex-row @[720px]:items-start @[720px]:justify-between">
                <CatalogFilterChips
                  filter={filter}
                  allCount={rows.length}
                  categories={categories.map(({ category, name, count }) => ({
                    id: category.id,
                    name,
                    count,
                  }))}
                  onFilter={setFilter}
                />
                <div className="flex flex-wrap items-center gap-1.5 @[720px]:border-s @[720px]:border-border @[720px]:ps-2">
                  <button
                    type="button"
                    aria-pressed={onlyFavorites}
                    onClick={() => setOnlyFavorites(!onlyFavorites)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                      onlyFavorites
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <StarIcon className="size-3.5 text-amber-500" fill="currentColor" aria-hidden />
                    {t('allTools.favorites', { count: favorites.length })}
                  </button>
                  <button
                    type="button"
                    aria-pressed={onlyRecent}
                    onClick={() => setOnlyRecent(!onlyRecent)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                      onlyRecent
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <ClockIcon className="size-3.5" aria-hidden />
                    {t('allTools.recent')}
                  </button>
                  <label className="relative inline-flex min-w-0 items-center">
                    <span className="sr-only">{t('allTools.sort')}</span>
                    <select
                      aria-label={t('allTools.sort')}
                      value={sortMode}
                      onChange={(event) => setSortMode(event.target.value as CatalogSortMode)}
                      className="h-8 appearance-none rounded-full border border-border bg-card py-1 ps-3 pe-7 text-xs font-medium text-foreground outline-none hover:border-input focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                    >
                      <option value="az">{t('allTools.sort.az')}</option>
                      <option value="used">{t('allTools.sort.used')}</option>
                      <option value="category">{t('allTools.sort.category')}</option>
                    </select>
                    <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs font-medium text-muted-foreground tabular-nums" aria-live="polite">
                  {filtered
                    ? t('allTools.results', { count: visible.length })
                    : t('allTools.showingAll', { count: rows.length })}
                </p>
                {showJump ? (
                  <nav aria-label={t('allTools.jump')} className="hidden flex-wrap items-center gap-1 @[480px]:flex">
                    {allLetters.map((letter) => {
                      const enabled = visibleLetters.has(letter)
                      return enabled ? (
                        <a
                          key={letter}
                          href={`#${letterSectionId(letter)}`}
                          className="catalog-jump"
                          onClick={(event) => {
                            event.preventDefault()
                            scrollTo(letterSectionId(letter))
                          }}
                        >
                          {letter}
                        </a>
                      ) : (
                        <span key={letter} className="catalog-jump" data-empty="">
                          {letter}
                        </span>
                      )
                    })}
                  </nav>
                ) : null}
              </div>
            </div>
          </div>

          {groups.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center">
              <SearchXIcon className="size-8 text-muted-foreground" aria-hidden />
              <div className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold">
                  {query.trim()
                    ? t('allTools.noMatchesQuery', { query: query.trim() })
                    : t('allTools.noMatches')}
                </h2>
                <p className="text-xs text-muted-foreground">{t('allTools.noMatchesHint')}</p>
              </div>
              <Button type="button" size="sm" onClick={resetFilters}>
                {t('allTools.resetFilters')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-8 pt-5">
              {groups.map((group, groupIndex) => {
                const offset = groups.slice(0, groupIndex).reduce((sum, item) => sum + item.rows.length, 0)
                const sectionId =
                  group.kind === 'letter' ? letterSectionId(group.id) : `catalog-group-${group.id}`
                return (
                  <section
                    key={group.id}
                    id={sectionId}
                    className="catalog-section"
                    aria-labelledby={`${sectionId}-label`}
                  >
                    <div className="flex items-center gap-3">
                      {group.kind === 'letter' ? (
                        <span className="catalog-letter" id={`${sectionId}-label`}>
                          {group.label}
                        </span>
                      ) : (
                        <h2 id={`${sectionId}-label`} className="text-sm font-semibold tracking-tight">
                          {group.label}
                        </h2>
                      )}
                      <span className="h-px flex-1 bg-border" aria-hidden />
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {t('allTools.letterCount', { count: group.rows.length })}
                      </span>
                      {groupIndex > 0 ? (
                        <button
                          type="button"
                          className="shrink-0 text-[11px] font-medium text-muted-foreground hover:text-primary"
                          onClick={() => {
                            scrollerRef.current?.scrollTo({
                              top: 0,
                              behavior: reduceMotion ? 'auto' : 'smooth',
                            })
                          }}
                        >
                          {t('allTools.backToTop')}
                        </button>
                      ) : null}
                    </div>
                    <ul className="catalog-grid" data-compact={compact ? '' : undefined}>
                      {group.rows.map((row, index) => (
                        <motion.li
                          key={row.tool.id}
                          className="min-w-0"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, ease: EASE, delay: Math.min(offset + index, 18) * 0.02 }}
                        >
                          <ToolRow
                            row={row}
                            showCategory
                            compact={compact}
                            favorite={favoriteSet.has(row.tool.id)}
                            onToggleFavorite={(id) => void toggle(id)}
                          />
                        </motion.li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </div>
      </div>
      <CategoryViewerHost
        open={viewerOpen}
        sections={sections}
        initialId={filter}
        onClose={(id) => {
          setFilter(id)
          setViewerOpen(false)
        }}
      />
    </MotionConfig>
  )
}
