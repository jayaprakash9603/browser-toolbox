import { useTranslation } from 'react-i18next'
import { ExternalLinkIcon, HeartIcon, MoreVerticalIcon } from 'lucide-react'

import { itemMeta, type BookmarkWorkspace } from '@/core/bookmarks'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
import { cn } from '@/shared/utils/cn'

import { BookmarkMetaLine } from './BookmarkMetaLine'
import { BookmarkThumb } from './BookmarkThumb'
import { BookmarkTile } from './BookmarkTile'
import { CardMenu, type CardMenuActions } from './CardMenu'
import { StatusBadges } from './StatusBadges'
import type { BookmarkRow } from './service'

export function BookmarkCard({
  row,
  workspace,
  mode,
  selected,
  duplicate,
  health,
  onSelect,
  onOpen,
  actions,
}: {
  row: BookmarkRow
  workspace: BookmarkWorkspace
  mode: 'visual' | 'compact'
  selected: boolean
  duplicate?: boolean
  health?: 'ok' | 'redirect' | 'broken' | 'auth' | 'blocked' | 'timeout' | 'network' | 'invalid'
  onSelect: (id: string, selected: boolean) => void
  onOpen: () => void
  actions: CardMenuActions
}) {
  const { t } = useTranslation()
  const meta = itemMeta(workspace, row.id)
  const collection = meta.collectionIds.map((id) => workspace.collections[id]).find(Boolean)
  const tags = meta.tagIds.slice(0, 3).map((id) => workspace.tags[id]).filter(Boolean)
  return (
    <article
      className={cn(
        'bookmark-card group flex flex-col gap-2 rounded-xl border border-border/80 bg-card p-2.5 transition-[border-color,background-color,box-shadow] duration-150',
        selected
          ? 'border-primary bg-primary/[0.04]'
          : 'hover:border-border hover:shadow-[0_2px_8px_-2px_rgb(15_23_42_/_0.06)]',
      )}
    >
      {mode === 'visual' && <BookmarkThumb bookmarkId={row.id} url={row.url} />}
      <div className="flex items-center gap-3">
        <Checkbox
          checked={selected}
          onCheckedChange={(value) => onSelect(row.id, value === true)}
          aria-label={row.title}
          className={cn(
            'shrink-0 transition-opacity',
            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
          )}
        />
        {mode === 'compact' && <BookmarkTile url={row.url} />}
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 cursor-pointer text-left">
          <p className="truncate text-xs font-semibold leading-snug transition-colors group-hover:text-primary">
            {row.title}
          </p>
          <BookmarkMetaLine
            url={row.url}
            folderPath={row.folderPath}
            collection={collection}
            dateAdded={row.dateAdded}
          />
          {meta.description ? (
            <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{meta.description}</p>
          ) : null}
        </button>
        <div className="flex shrink-0 items-center gap-0.5 text-muted-foreground opacity-80 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <Button
            size="icon-xs"
            variant="ghost"
            className={cn('size-8', meta.favorite && 'text-rose-500 opacity-100')}
            aria-label={meta.favorite ? t('bookmarks.unfavorite') : t('bookmarks.favorite')}
            onClick={actions.onFavorite}
          >
            <HeartIcon className={cn('size-3.5', meta.favorite && 'fill-current')} />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            className="size-8"
            aria-label={t('bookmarks.open')}
            onClick={onOpen}
          >
            <ExternalLinkIcon className="size-3.5" />
          </Button>
          <CardMenu actions={actions} trigger={<MoreVerticalIcon className="size-3.5" />} />
        </div>
      </div>
      {(tags.length > 0 || duplicate || health === 'broken' || meta.readingStatus) && (
        <div className="flex flex-wrap items-center gap-1 pl-7">
          {tags.map((tag) => (
            <span key={tag.id} className="rounded-full bg-muted px-1.5 py-px text-[10px] text-muted-foreground">
              {tag.name}
            </span>
          ))}
          <StatusBadges meta={meta} health={health} duplicate={duplicate} />
        </div>
      )}
    </article>
  )
}
