import type { PointerEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenIcon,
  CopyIcon,
  ExternalLinkIcon,
  GripVerticalIcon,
  HeartIcon,
  LinkIcon,
  MoreVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react'
import { Reorder, motion, useDragControls, useReducedMotion } from 'motion/react'

import { itemMeta, type BookmarkWorkspace } from '@/core/bookmarks'
import { Button } from '@/shared/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { cn } from '@/shared/utils/cn'

import { BookmarkMetaLine } from './BookmarkMetaLine'
import { BookmarkTile } from './BookmarkTile'
import type { BookmarkRow } from './service'

const clearSelection = () => window.getSelection()?.removeAllRanges()

export interface BookmarkRowActions {
  onOpen: () => void
  onCopyUrl: () => void
  onCopyMarkdown: () => void
  onEdit: () => void
  onDelete: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  onFavorite?: () => void
  onReading?: (status: 'unread' | 'reading' | 'completed' | 'archived') => void
}

interface BookmarkResultRowProps extends BookmarkRowActions {
  row: BookmarkRow
  workspace?: BookmarkWorkspace
  highlighted?: boolean
  duplicate?: boolean
  showFolder?: boolean
  reorderable?: boolean
  onDragEnd?: () => void
  badges?: ReactNode
}

const ROW_CLASS =
  'bookmark-card group relative flex min-h-[3.25rem] items-center gap-2 rounded-xl border border-border/80 bg-card p-2.5 transition-[border-color,background-color,box-shadow] duration-150 hover:border-border hover:bg-card hover:shadow-[0_2px_8px_-2px_rgb(15_23_42_/_0.06)]'

export function BookmarkResultRow({
  row,
  highlighted,
  reorderable,
  onDragEnd,
  ...rest
}: BookmarkResultRowProps) {
  const reduce = useReducedMotion()
  const controls = useDragControls()
  const className = cn(ROW_CLASS, highlighted && 'border-primary/40 bg-primary/[0.04]')

  if (reorderable) {
    return (
      <Reorder.Item
        as="div"
        value={row.id}
        dragListener={false}
        dragControls={controls}
        onDragStart={clearSelection}
        onDragEnd={onDragEnd}
        whileDrag={{ scale: 1.015, boxShadow: '0 10px 28px -8px rgb(0 0 0 / 0.35)', zIndex: 20 }}
        transition={{ duration: 0.18 }}
        className={cn(className, 'relative select-none')}
      >
        <DragHandle
          onPointerDown={(event) => {
            event.preventDefault()
            controls.start(event)
          }}
        />
        <RowBody row={row} {...rest} />
      </Reorder.Item>
    )
  }

  return (
    <motion.div
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      <RowBody row={row} {...rest} />
    </motion.div>
  )
}

function DragHandle({ onPointerDown }: { onPointerDown: (event: PointerEvent) => void }) {
  const { t } = useTranslation()
  return (
    <span
      role="img"
      aria-label={t('bookmarks.dragHandle')}
      title={t('bookmarks.dragHandle')}
      onPointerDown={onPointerDown}
      className="flex h-9 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
    >
      <GripVerticalIcon className="size-4" aria-hidden />
    </span>
  )
}

function RowBody({
  row,
  workspace,
  duplicate,
  showFolder,
  badges,
  onOpen,
  onCopyUrl,
  onCopyMarkdown,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onFavorite,
  onReading,
}: Omit<BookmarkResultRowProps, 'highlighted' | 'reorderable' | 'onDragEnd'>) {
  const { t } = useTranslation()
  const meta = workspace ? itemMeta(workspace, row.id) : undefined
  const collection = meta?.collectionIds.map((id) => workspace?.collections[id]).find(Boolean)
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${t('bookmarks.open')}: ${row.title}`}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BookmarkTile url={row.url} />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
              {row.title}
            </span>
            {duplicate && (
              <span className="shrink-0 rounded-full border border-amber-500/35 bg-amber-500/10 px-1.5 py-px text-[9px] font-medium text-amber-600 dark:text-amber-400">
                {t('bookmarks.duplicateBadge')}
              </span>
            )}
          </span>
          <BookmarkMetaLine
            url={row.url}
            folderPath={row.folderPath}
            showFolder={showFolder}
            collection={collection}
            dateAdded={row.dateAdded}
          />
          {badges}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 text-muted-foreground opacity-80 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
        {onFavorite && (
          <Button
            size="icon-xs"
            variant="ghost"
            className={cn('size-8 shrink-0', meta?.favorite && 'text-rose-500 opacity-100')}
            aria-label={meta?.favorite ? t('bookmarks.unfavorite') : t('bookmarks.favorite')}
            title={meta?.favorite ? t('bookmarks.unfavorite') : t('bookmarks.favorite')}
            onClick={onFavorite}
          >
            <HeartIcon className={cn('size-3.5', meta?.favorite && 'fill-current')} />
          </Button>
        )}
        <Button
          size="icon-xs"
          variant="ghost"
          className="size-8 shrink-0"
          aria-label={t('bookmarks.open')}
          title={t('bookmarks.open')}
          onClick={onOpen}
        >
          <ExternalLinkIcon className="size-3.5" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-xs"
              variant="ghost"
              className="size-8 shrink-0"
              aria-label={t('bookmarks.exportMenu')}
            >
              <MoreVerticalIcon className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <PencilIcon className="size-4" />
              {t('bookmarks.edit')}
            </DropdownMenuItem>
            {onFavorite && (
              <DropdownMenuItem onSelect={onFavorite}>
                <HeartIcon className="size-4" />
                {t('bookmarks.favorite')}
              </DropdownMenuItem>
            )}
            {onReading && (
              <DropdownMenuItem onSelect={() => onReading('unread')}>
                <BookOpenIcon className="size-4" />
                {t('bookmarks.markUnread')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={onCopyUrl}>
              <LinkIcon className="size-4" />
              {t('bookmarks.copyUrl')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCopyMarkdown}>
              <CopyIcon className="size-4" />
              {t('bookmarks.copyMarkdownLine')}
            </DropdownMenuItem>
            {(onMoveUp || onMoveDown) && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!onMoveUp} onSelect={onMoveUp}>
                  <ArrowUpIcon className="size-4" />
                  {t('bookmarks.moveUp')}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!onMoveDown} onSelect={onMoveDown}>
                  <ArrowDownIcon className="size-4" />
                  {t('bookmarks.moveDown')}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
              <Trash2Icon className="size-4" />
              {t('bookmarks.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  )
}
