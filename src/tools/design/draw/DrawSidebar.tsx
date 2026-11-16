import { useState, type CSSProperties } from 'react'
import {
  ChevronRightIcon,
  FileTextIcon,
  FolderIcon,
  FolderPlusIcon,
  HomeIcon,
  LayoutGridIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DrawDrawing, DrawFolder } from '@/core/draw'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { cn } from '@/shared/utils/cn'

import { childFolders, unfiledDrawings, type DrawView } from './logic'

export function DrawSidebar({
  folders,
  drawings,
  view,
  query,
  onQuery,
  onView,
  onOpenDrawing,
  onNewDrawing,
  onNewFolder,
}: {
  folders: DrawFolder[]
  drawings: DrawDrawing[]
  view: DrawView
  query: string
  onQuery: (query: string) => void
  onView: (view: DrawView) => void
  onOpenDrawing: (drawing: DrawDrawing) => void
  onNewDrawing: () => void
  onNewFolder: () => void
}) {
  const { t } = useTranslation()
  const live = drawings.filter((drawing) => drawing.trashedAt == null)
  const starred = live.filter((drawing) => drawing.starred)
  const trashed = drawings.filter((drawing) => drawing.trashedAt != null).length
  const roots = childFolders(folders, null)
  const loose = unfiledDrawings(live)

  return (
    <nav
      className="flex h-full min-h-0 w-[13.75rem] shrink-0 flex-col gap-1 border-r bg-muted/20 px-2 py-2"
      aria-label={t('draw.drawings')}
    >
      <div className="flex gap-1">
        <Button type="button" size="xs" className="min-h-9 flex-1 justify-start" onClick={onNewDrawing}>
          <PlusIcon />
          {t('draw.new')}
          <kbd className="ml-auto rounded border bg-background/80 px-1 text-[10px] font-medium text-muted-foreground">
            N
          </kbd>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="min-h-9 min-w-9"
          aria-label={t('draw.newFolder')}
          title={t('draw.newFolder')}
          onClick={onNewFolder}
        >
          <FolderPlusIcon />
        </Button>
      </div>
      <div className="relative pb-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={t('draw.search')}
          aria-label={t('draw.search')}
          className="h-8 bg-background pl-7 text-[13px]"
        />
      </div>
      <SidebarButton
        active={view === 'home'}
        icon={HomeIcon}
        label={t('draw.home')}
        onClick={() => onView('home')}
      />
      <SidebarButton
        active={view === 'all'}
        icon={LayoutGridIcon}
        label={t('draw.all')}
        count={live.length}
        onClick={() => onView('all')}
      />
      {starred.length > 0 ? (
        <div className="min-h-0">
          <p className="px-2 pt-2 pb-1 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            {t('draw.starred')}
          </p>
          {starred.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenDrawing(item)}
              className="flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-[13px] hover:bg-accent"
            >
              <StarIcon className="size-3.5 shrink-0 fill-amber-500 text-amber-500" />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
            </button>
          ))}
        </div>
      ) : null}
      <p className="px-2 pt-2 pb-1 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
        {t('draw.drawings')}
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {roots.map((folder) => (
          <FolderBranch
            key={folder.id}
            folder={folder}
            folders={folders}
            drawings={live}
            view={view}
            onView={onView}
            onOpenDrawing={onOpenDrawing}
          />
        ))}
        {loose.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpenDrawing(item)}
            className="flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-[13px] hover:bg-accent"
          >
            <FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
          </button>
        ))}
      </div>
      <SidebarButton
        active={view === 'trash'}
        icon={Trash2Icon}
        label={t('draw.trash')}
        count={trashed}
        onClick={() => onView('trash')}
      />
    </nav>
  )
}

function FolderBranch({
  folder,
  folders,
  drawings,
  view,
  onView,
  onOpenDrawing,
  depth = 0,
}: {
  folder: DrawFolder
  folders: DrawFolder[]
  drawings: DrawDrawing[]
  view: DrawView
  onView: (view: DrawView) => void
  onOpenDrawing: (drawing: DrawDrawing) => void
  depth?: number
}) {
  const children = childFolders(folders, folder.id)
  const nested = drawings.filter((drawing) => drawing.folderId === folder.id)
  const expandable = children.length > 0 || nested.length > 0
  const [open, setOpen] = useState(true)
  const count = nested.length

  return (
    <div>
      <div className="flex min-w-0 items-center">
        {expandable ? (
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent"
            aria-expanded={open}
            aria-label={folder.name}
            onClick={() => setOpen((current) => !current)}
          >
            <ChevronRightIcon className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span className="w-7 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
        <SidebarButton
          active={view === folder.id}
          icon={FolderIcon}
          label={folder.name}
          count={count}
          style={{ paddingLeft: 4 + depth * 8 }}
          onClick={() => onView(folder.id)}
        />
        </div>
      </div>
      {open
        ? children.map((child) => (
            <FolderBranch
              key={child.id}
              folder={child}
              folders={folders}
              drawings={drawings}
              view={view}
              onView={onView}
              onOpenDrawing={onOpenDrawing}
              depth={depth + 1}
            />
          ))
        : null}
      {open
        ? nested.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenDrawing(item)}
              style={{ paddingLeft: 28 + depth * 8 }}
              className="flex min-h-8 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] hover:bg-accent"
            >
              <FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
            </button>
          ))
        : null}
    </div>
  )
}

function SidebarButton({
  active,
  icon: Icon,
  label,
  count,
  onClick,
  style,
}: {
  active: boolean
  icon: typeof LayoutGridIcon
  label: string
  count?: number
  onClick: () => void
  style?: CSSProperties
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={style}
      className={cn(
        'flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-[13px] hover:bg-accent',
        active && 'bg-primary/10 font-medium text-primary',
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count != null ? <span className="text-[10px] text-muted-foreground tabular-nums">{count}</span> : null}
    </button>
  )
}
