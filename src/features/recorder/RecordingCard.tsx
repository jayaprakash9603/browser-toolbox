import { CheckIcon, MoreHorizontalIcon, PencilIcon, PlayIcon, Share2Icon, VideoIcon } from 'lucide-react'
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
import { deferAfterMenu } from '@/shared/utils/pointerLock'

export type LibraryAction =
  | 'preview'
  | 'edit'
  | 'captions'
  | 'rename'
  | 'move'
  | 'copy'
  | 'download'
  | 'share'
  | 'link'
  | 'watchLater'
  | 'delete'

interface RecordingCardProps {
  recording: RecordingMeta
  view: 'grid' | 'list'
  selectMode: boolean
  selected: boolean
  onOpen: (id: string) => void
  onToggleSelect: (id: string) => void
  onAction: (id: string, action: LibraryAction) => void
}

function Thumbnail({ recording }: { recording: RecordingMeta }) {
  if (recording.thumbnail) {
    return <img src={recording.thumbnail} alt="" className="h-full w-full object-cover" />
  }
  return (
    <span className="flex h-full w-full items-center justify-center bg-muted">
      <VideoIcon className="size-8 text-muted-foreground" />
    </span>
  )
}

export function RecordingCard({ recording, view, selectMode, selected, onOpen, onToggleSelect, onAction }: RecordingCardProps) {
  const { t } = useTranslation()
  const date = new Date(recording.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const run = (action: LibraryAction) => {
    deferAfterMenu(() => onAction(recording.id, action))
  }

  const activate = () => (selectMode ? onToggleSelect(recording.id) : onOpen(recording.id))

  const checkMark = (
    <span
      aria-hidden
      className={cn(
        'flex size-5 items-center justify-center rounded-full border-2 bg-background transition-colors',
        selected ? 'border-primary bg-primary text-primary-foreground' : 'border-white/90 text-transparent',
      )}
    >
      <CheckIcon className="size-3.5" />
    </span>
  )

  const moreMenu = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.more')}>
          <MoreHorizontalIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" collisionPadding={12} className="w-56 max-h-none overflow-y-visible">
        <DropdownMenuItem onSelect={() => run('preview')}>{t('recorder.menu.preview')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('edit')}>{t('recorder.menu.edit')}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run('share')}>{t('recorder.menu.share')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('download')}>{t('recorder.menu.download')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('link')}>{t('recorder.menu.copyLink')}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run('rename')}>{t('recorder.menu.rename')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('captions')}>{t('recorder.menu.captions')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('move')}>{t('recorder.menu.move')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('copy')}>{t('recorder.menu.copy')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('watchLater')}>
          {recording.watchLater ? t('recorder.menu.removeLater') : t('recorder.menu.watchLater')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onSelect={() => run('delete')}>
          {t('recorder.menu.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  if (view === 'list') {
    return (
      <article
        className={cn(
          'group flex items-center gap-4 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40',
          selected && 'border-primary bg-primary/5',
        )}
      >
        <button
          type="button"
          className="relative h-16 w-28 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-muted"
          onClick={activate}
          aria-label={recording.name}
        >
          <Thumbnail recording={recording} />
          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 font-mono text-[10px] text-white">
            {formatDuration(recording.durationMs)}
          </span>
          {selectMode && <span className="absolute top-1 left-1">{checkMark}</span>}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold" title={recording.name}>
            {recording.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {date} • {formatDuration(recording.durationMs)} • {formatBytes(recording.size)}
          </p>
        </div>
        {recording.watchLater && (
          <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 sm:inline">
            {t('recorder.library.laterBadge')}
          </span>
        )}
        {!selectMode && (
          <div className="flex items-center gap-1 opacity-100 transition-opacity md:opacity-60 md:group-hover:opacity-100">
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.share')} onClick={() => onAction(recording.id, 'share')}>
              <Share2Icon className="size-4" />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.edit')} onClick={() => onAction(recording.id, 'edit')}>
              <PencilIcon className="size-4" />
            </Button>
            {moreMenu}
          </div>
        )}
      </article>
    )
  }

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow hover:shadow-md',
        selected && 'border-primary ring-2 ring-primary/40',
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-muted">
        <button
          type="button"
          className="absolute inset-0 cursor-pointer"
          onClick={activate}
          aria-label={recording.name}
        >
          <Thumbnail recording={recording} />
          {!selectMode && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
              <span className="flex size-12 scale-90 items-center justify-center rounded-full bg-white/90 text-slate-900 opacity-0 shadow-lg transition-all group-hover:scale-100 group-hover:opacity-100">
                <PlayIcon className="size-5 fill-current" />
              </span>
            </span>
          )}
        </button>
        <span className="pointer-events-none absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[11px] text-white">
          {formatDuration(recording.durationMs)}
        </span>
        {recording.watchLater && (
          <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
            {t('recorder.library.laterBadge')}
          </span>
        )}
        {selectMode && <span className="pointer-events-none absolute top-2 left-2">{checkMark}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h2 className="truncate font-semibold" title={recording.name}>
            {recording.name}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {date} • {formatBytes(recording.size)}
          </p>
        </div>
        {!selectMode && (
          <div className="mt-auto flex items-center justify-end gap-1 border-t pt-3">
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.share')} onClick={() => onAction(recording.id, 'share')}>
              <Share2Icon className="size-4 text-primary" />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={t('recorder.menu.edit')} onClick={() => onAction(recording.id, 'edit')}>
              <PencilIcon className="size-4" />
            </Button>
            {moreMenu}
          </div>
        )}
      </div>
    </article>
  )
}
