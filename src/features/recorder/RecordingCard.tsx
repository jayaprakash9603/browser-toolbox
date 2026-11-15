import { MoreHorizontalIcon, PencilIcon, ScissorsIcon, Share2Icon, VideoIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatBytes, formatDuration } from '@/core/recorder/format'
import type { RecordingMeta } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { cn } from '@/shared/utils/cn'

export type LibraryAction =
  | 'preview'
  | 'edit'
  | 'captions'
  | 'rename'
  | 'move'
  | 'copy'
  | 'share'
  | 'link'
  | 'watchLater'
  | 'delete'

interface RecordingCardProps {
  recording: RecordingMeta
  view: 'grid' | 'list'
  onOpen: (id: string) => void
  onAction: (id: string, action: LibraryAction) => void
}

export function RecordingCard({ recording, view, onOpen, onAction }: RecordingCardProps) {
  const { t } = useTranslation()
  const date = new Date(recording.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.preview')}>
          <MoreHorizontalIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="top"
        collisionPadding={12}
        className="w-56 max-h-none overflow-y-visible"
      >
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'share')}>{t('recorder.menu.share')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'link')}>{t('recorder.menu.copyLink')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'preview')}>{t('recorder.menu.preview')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'edit')}>{t('recorder.menu.edit')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'captions')}>{t('recorder.menu.captions')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'rename')}>{t('recorder.menu.rename')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'move')}>{t('recorder.menu.move')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'copy')}>{t('recorder.menu.copy')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(recording.id, 'watchLater')}>
          {recording.watchLater ? t('recorder.menu.removeLater') : t('recorder.menu.watchLater')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onSelect={() => onAction(recording.id, 'delete')}>
          {t('recorder.menu.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const thumb = recording.thumbnail ? (
    <img src={recording.thumbnail} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="flex h-full w-full items-center justify-center bg-muted">
      <VideoIcon className="size-8 text-muted-foreground" />
    </span>
  )

  if (view === 'list') {
    return (
      <article className="flex items-center gap-3 rounded-xl border bg-card p-3">
        <button type="button" className="h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-muted" onClick={() => onOpen(recording.id)}>
          {thumb}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{recording.name}</h2>
          <p className="text-xs text-muted-foreground">
            {date} • {formatDuration(recording.durationMs)} • {formatBytes(recording.size)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.share')} onClick={() => onAction(recording.id, 'share')}>
            <Share2Icon className="size-4" />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.edit')} onClick={() => onAction(recording.id, 'edit')}>
            <ScissorsIcon className="size-4" />
          </Button>
          {menu}
        </div>
      </article>
    )
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs">
      <button type="button" className="relative aspect-video w-full overflow-hidden bg-muted" onClick={() => onOpen(recording.id)}>
        {thumb}
      </button>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h2 className="truncate font-semibold" title={recording.name}>
              {recording.name}
            </h2>
            <VideoIcon className="size-4 shrink-0 text-muted-foreground" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {date} • {formatDuration(recording.durationMs)}
          </p>
          <p className="text-xs text-muted-foreground">{formatBytes(recording.size)}</p>
        </div>
        <div className="mt-auto flex items-center justify-between border-t pt-3">
          <span className="text-xs font-medium text-muted-foreground">{t('recorder.library.you')}</span>
          <div className={cn('flex items-center gap-1 text-muted-foreground')}>
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.share')} onClick={() => onAction(recording.id, 'share')}>
              <Share2Icon className="size-4 text-primary" />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.edit')} onClick={() => onAction(recording.id, 'edit')}>
              <PencilIcon className="size-4" />
            </Button>
            {menu}
          </div>
        </div>
      </div>
    </article>
  )
}
