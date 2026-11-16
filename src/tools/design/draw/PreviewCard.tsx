import { FolderIcon, StarIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import type { DrawDrawing, DrawFolder } from '@/core/draw'
import { cn } from '@/shared/utils/cn'

import { folderById, formatAgo } from './logic'

export function PreviewCard({
  drawing,
  folders,
  onOpen,
  actions,
}: {
  drawing: DrawDrawing
  folders: DrawFolder[]
  onOpen: (drawing: DrawDrawing) => void
  actions?: ReactNode
}) {
  const previewRef = useRef<HTMLDivElement>(null)
  const folder = folderById(folders, drawing.folderId)

  useEffect(() => {
    const node = previewRef.current
    if (!node) return
    let cancelled = false
    node.replaceChildren()
    void import('@excaliself/components/drawing-gallery/preview').then(({ renderPreviewSvg }) => {
      if (cancelled) return
      void renderPreviewSvg(drawing.data).then((svg) => {
        if (cancelled || !previewRef.current || !svg) return
        svg.style.width = '100%'
        svg.style.height = '100%'
        previewRef.current.replaceChildren(svg)
      })
    })
    return () => {
      cancelled = true
    }
  }, [drawing.data])

  return (
    <div className="group relative flex min-h-40 flex-col overflow-hidden rounded-xl border border-border/80 bg-gradient-to-b from-card to-muted/20 text-left shadow-xs transition-[box-shadow,border-color] duration-150 hover:border-foreground/20 hover:shadow-md">
      {actions ? (
        <div
          className="absolute top-2 right-2 z-20 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {actions}
        </div>
      ) : null}
      <button type="button" onClick={() => onOpen(drawing)} className="flex min-h-40 flex-col text-left">
        <div
          ref={previewRef}
          className="h-28 bg-background p-2 dark:[filter:invert(93%)_hue-rotate(180deg)] [&_svg]:h-full [&_svg]:w-full [&_svg]:object-contain"
        />
        <span className="flex flex-col gap-0.5 border-t px-3 py-2">
          <span className="flex items-center gap-1">
            {drawing.starred ? (
              <StarIcon className="size-3.5 shrink-0 fill-amber-500 text-amber-500" />
            ) : null}
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{drawing.name}</span>
          </span>
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {folder ? (
              <>
                <FolderIcon className="size-3 shrink-0" />
                <span className="truncate">{folder.name}</span>
                <span aria-hidden>·</span>
              </>
            ) : null}
            <span className="shrink-0">{formatAgo(drawing.updatedAt)}</span>
          </span>
        </span>
      </button>
    </div>
  )
}

export function DrawingRow({
  drawing,
  active,
  onOpen,
}: {
  drawing: DrawDrawing
  active?: boolean
  onOpen: (drawing: DrawDrawing) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(drawing)}
      className={cn(
        'flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-accent',
        active && 'bg-primary/10 text-primary',
      )}
    >
      {drawing.starred ? <StarIcon className="size-3.5 shrink-0 fill-current text-amber-500" /> : null}
      <span className="min-w-0 flex-1 truncate">{drawing.name}</span>
      <span className="shrink-0 text-[10px] text-muted-foreground">{formatAgo(drawing.updatedAt)}</span>
    </button>
  )
}
