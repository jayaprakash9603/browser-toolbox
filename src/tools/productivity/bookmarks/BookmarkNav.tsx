import { useTranslation } from 'react-i18next'
import {
  BookmarkIcon,
  BookOpenIcon,
  HeartIcon,
  InboxIcon,
  LayersIcon,
  LayoutGridIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TagsIcon,
} from 'lucide-react'

import type { BookmarkFilterChip, BookmarkNavId, BookmarkStats } from '@/core/bookmarks'
import { cn } from '@/shared/utils/cn'

const ITEMS: {
  id: BookmarkNavId
  icon: typeof BookmarkIcon
  label: string
  count?: keyof BookmarkStats
}[] = [
  { id: 'all', icon: BookmarkIcon, label: 'bookmarks.nav.all', count: 'bookmarks' },
  { id: 'collections', icon: LayersIcon, label: 'bookmarks.nav.collections' },
  { id: 'projects', icon: LayoutGridIcon, label: 'bookmarks.nav.projects' },
  { id: 'favorites', icon: HeartIcon, label: 'bookmarks.nav.favorites', count: 'favorites' },
  { id: 'reading', icon: BookOpenIcon, label: 'bookmarks.nav.reading', count: 'unread' },
  { id: 'tags', icon: TagsIcon, label: 'bookmarks.nav.tags' },
  { id: 'health', icon: ShieldCheckIcon, label: 'bookmarks.nav.health', count: 'broken' },
]

const FILTERS: {
  chip: BookmarkFilterChip
  icon: typeof BookmarkIcon
  label: string
  count: keyof BookmarkStats
  tone: string
}[] = [
  {
    chip: 'uncategorized',
    icon: InboxIcon,
    label: 'bookmarks.stat.uncategorized',
    count: 'uncategorized',
    tone: 'text-muted-foreground',
  },
  {
    chip: 'recent',
    icon: SparklesIcon,
    label: 'bookmarks.stat.recent',
    count: 'recent',
    tone: 'text-sky-600',
  },
]

export function BookmarkNav({
  value,
  onChange,
  stats,
  chips,
  onToggle,
}: {
  value: BookmarkNavId
  onChange: (id: BookmarkNavId) => void
  stats: BookmarkStats
  chips: readonly BookmarkFilterChip[]
  onToggle: (chip: BookmarkFilterChip) => void
}) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('bookmarks.nav.all')} className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-0.5">
      {ITEMS.map((item) => {
        const Icon = item.icon
        const selected = value === item.id
        const count = item.count ? stats[item.count] : undefined
        return (
          <button
            key={item.id}
            type="button"
            aria-current={selected ? 'page' : undefined}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs transition-colors duration-150',
              selected
                ? 'bg-primary font-semibold text-primary-foreground shadow-xs'
                : 'bg-muted/70 font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {t(item.label)}
            {count != null && (
              <span className={cn('tabular-nums', selected ? 'text-primary-foreground/90' : 'font-bold text-foreground')}>
                {count}
              </span>
            )}
          </button>
        )
      })}
      <span className="mx-0.5 h-4 w-px shrink-0 bg-border" aria-hidden />
      {FILTERS.map((item) => {
        const Icon = item.icon
        const active = chips.includes(item.chip)
        return (
          <button
            key={item.chip}
            type="button"
            onClick={() => onToggle(item.chip)}
            className={cn(
              'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors duration-150',
              active
                ? 'border-primary/40 bg-primary/10 text-foreground'
                : 'border-border bg-card text-muted-foreground hover:border-border hover:text-foreground',
            )}
          >
            <Icon className={cn('size-3.5', item.tone)} aria-hidden />
            {t(item.label)}
            <span className="font-bold text-foreground tabular-nums">{stats[item.count]}</span>
          </button>
        )
      })}
    </nav>
  )
}
