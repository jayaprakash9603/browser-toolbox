import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { GalleryHorizontalEndIcon } from 'lucide-react'

import { cn } from '@/shared/utils/cn'

import '@/app/pages/all-tools/all-tools.css'
import '@/app/pages/all-tools/i18n'

export function CatalogFilterChips({
  filter,
  allCount,
  categories,
  onFilter,
  viewerOpen,
  onOpenFullView,
  className,
}: {
  filter: string
  allCount: number
  categories: readonly { id: string; name: string; count: number; icon?: ReactNode }[]
  onFilter: (id: string) => void
  viewerOpen?: boolean
  onOpenFullView?: () => void
  className?: string
}) {
  const { t } = useTranslation()

  return (
    <div className={cn('flex min-w-0 items-start gap-1.5', className)}>
      <div
        role="group"
        aria-label={t('allTools.filter')}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
      >
        <CatalogChip active={filter === 'all'} count={allCount} onClick={() => onFilter('all')}>
          {t('allTools.all')}
        </CatalogChip>
        {categories.map(({ id, name, count, icon }) => (
          <CatalogChip
            key={id}
            active={filter === id}
            suite={id}
            count={count}
            onClick={() => onFilter(filter === id ? 'all' : id)}
          >
            {icon ?? <span className="catalog-dot" aria-hidden />}
            {name}
          </CatalogChip>
        ))}
      </div>
      {onOpenFullView ? (
        <button
          type="button"
          onClick={onOpenFullView}
          aria-haspopup="dialog"
          aria-expanded={viewerOpen}
          aria-label={t('allTools.viewer.open')}
          title={t('allTools.viewer.open')}
          className="group my-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border bg-card text-muted-foreground outline-none transition-[color,border-color,background-color] duration-200 hover:border-primary/35 hover:bg-primary/[0.06] hover:text-primary focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:active:scale-100"
        >
          <GalleryHorizontalEndIcon
            className="size-4 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none"
            aria-hidden
          />
        </button>
      ) : null}
    </div>
  )
}

function CatalogChip({
  active,
  suite,
  count,
  onClick,
  children,
}: {
  active: boolean
  suite?: string
  count: number
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      data-suite={suite}
      className={cn(
        'catalog-suite inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-medium text-pretty outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-muted-foreground hover:border-input hover:text-foreground',
      )}
    >
      {children}
      <span className="tabular-nums">({count})</span>
    </button>
  )
}
