import { ChevronRightIcon, StarIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Link } from '@/app/router'
import { capabilityTag, type CapabilityTag } from '@/app/pages/all-tools/capabilityTag'
import type { ToolDefinition } from '@/core/registry'
import { cn } from '@/shared/utils/cn'

import '@/app/pages/all-tools/all-tools.css'

const CAPABILITY_LABEL: Record<CapabilityTag, `allTools.capability.${CapabilityTag}`> = {
  page: 'allTools.capability.page',
  offline: 'allTools.capability.offline',
  devtools: 'allTools.capability.devtools',
  popup: 'allTools.capability.popup',
  panel: 'allTools.capability.panel',
  capture: 'allTools.capability.capture',
}

export type Row = {
  tool: ToolDefinition
  name: string
  description: string
  categoryName: string
  categoryId: string
  haystack: string
}

export function ToolRow({
  row,
  showCategory,
  compact = false,
  favorite = false,
  onToggleFavorite,
}: {
  row: Row
  showCategory: boolean
  compact?: boolean
  favorite?: boolean
  onToggleFavorite?: (toolId: string) => void
}) {
  const { t } = useTranslation()
  const { tool, name, description, categoryName, categoryId } = row
  const Icon = tool.icon
  const tag = capabilityTag(tool)

  return (
    <article className="catalog-suite relative h-full min-w-0" data-suite={categoryId}>
      <Link
        to={tool.route}
        onMouseEnter={() => void tool.loader()}
        onFocus={() => void tool.loader()}
        data-compact={compact ? '' : undefined}
        className="catalog-card"
      >
        <header className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="catalog-card-emblem" aria-hidden>
              <Icon />
            </span>
            <h3 className="catalog-card-title pt-0.5">{name}</h3>
          </div>
          <span
            className={cn('mt-0.5 flex shrink-0 items-center gap-0.5', onToggleFavorite ? 'pr-9' : '')}
            aria-hidden
          >
            <ChevronRightIcon className="size-4 text-muted-foreground" />
          </span>
        </header>
        {!compact && description ? <p className="catalog-card-desc">{description}</p> : null}
        <footer className="mt-auto flex flex-wrap items-center gap-1.5 pt-0.5">
          {showCategory ? (
            <span className="catalog-card-chip" data-kind="category">
              {categoryName}
            </span>
          ) : null}
          <span className="catalog-card-chip" data-kind="capability">
            {t(CAPABILITY_LABEL[tag])}
          </span>
        </footer>
      </Link>
      {onToggleFavorite ? (
        <button
          type="button"
          className={cn(
            'absolute top-1.5 right-1.5 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:text-amber-500 focus-visible:ring-2 focus-visible:ring-ring',
            favorite && 'text-amber-500',
          )}
          aria-pressed={favorite}
          aria-label={favorite ? t('common.removeFromFavorites') : t('common.addToFavorites')}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onToggleFavorite(tool.id)
          }}
        >
          <StarIcon className="size-4" fill={favorite ? 'currentColor' : 'none'} aria-hidden />
        </button>
      ) : null}
    </article>
  )
}
