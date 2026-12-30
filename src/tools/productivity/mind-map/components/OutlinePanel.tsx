import { useState, type DragEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Pencil,
  X,
} from 'lucide-react'

import { visibleOutline, type OutlineItem } from '@/core/mindmap/find'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { cn } from '@/shared/utils/cn'

export type DropPosition = 'before' | 'after' | 'in'

export interface OutlinePanelProps {
  /** Every topic in depth-first order. Rows under folded topics are hidden here, not removed. */
  items: readonly OutlineItem[]
  /** Ids of folded topics. */
  collapsed: ReadonlySet<string>
  selectedId: string | null
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onRename: (id: string, text: string) => void
  onMove: (id: string, target: { id: string; position: DropPosition }) => void
  onMoveAdjacent: (id: string, direction: 'up' | 'down') => void
  /** Whether `dragId` may be dropped on `targetId` (a topic cannot move into its own subtree). */
  canDrop: (dragId: string, targetId: string) => boolean
  onClose: () => void
}

interface DropIndicator {
  id: string
  position: DropPosition
}

/** The root has no fold control in the engine, so only nested topics fold here; Expand all and Collapse all cover the root. */
function foldable(item: OutlineItem): boolean {
  return item.depth > 0 && item.childCount > 0
}

/**
 * Folding outline of the map. The list is the single scroll area of the panel. Rows fold and
 * unfold, rename on double-click or the pencil, move with the arrow buttons, and reorder by drag
 * and drop: the top quarter of a row drops before it, the bottom quarter after it, and the middle
 * nests the dragged topic under it.
 */
export function OutlinePanel({
  items,
  collapsed,
  selectedId,
  onSelect,
  onToggle,
  onExpandAll,
  onCollapseAll,
  onRename,
  onMove,
  onMoveAdjacent,
  canDrop,
  onClose,
}: OutlinePanelProps) {
  const { t } = useTranslation()
  const rows = visibleOutline(items, collapsed)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [drop, setDrop] = useState<DropIndicator | null>(null)

  const startRename = (item: OutlineItem) => {
    setEditingId(item.id)
    setDraft(item.text)
  }

  const commitRename = (item: OutlineItem) => {
    const next = draft.trim()
    setEditingId(null)
    if (next !== '' && next !== item.text) onRename(item.id, next)
  }

  const positionFor = (event: DragEvent<HTMLElement>): DropPosition => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientY - rect.top) / Math.max(rect.height, 1)
    if (ratio < 0.25) return 'before'
    if (ratio > 0.75) return 'after'
    return 'in'
  }

  const handleDragOver = (event: DragEvent<HTMLElement>, item: OutlineItem) => {
    if (!dragId || !canDrop(dragId, item.id)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const position = positionFor(event)
    setDrop((current) =>
      current?.id === item.id && current.position === position
        ? current
        : { id: item.id, position },
    )
  }

  const handleDrop = (event: DragEvent<HTMLElement>, item: OutlineItem) => {
    if (!dragId || !canDrop(dragId, item.id)) return
    event.preventDefault()
    const position = positionFor(event)
    const source = dragId
    setDragId(null)
    setDrop(null)
    if (source !== item.id) onMove(source, { id: item.id, position })
  }

  const endDrag = () => {
    setDragId(null)
    setDrop(null)
  }

  const handleRowKey = (event: KeyboardEvent<HTMLButtonElement>, item: OutlineItem) => {
    const expanded = !collapsed.has(item.id)
    if (event.key === 'ArrowRight' && foldable(item) && !expanded) {
      event.preventDefault()
      onToggle(item.id)
    } else if (event.key === 'ArrowLeft' && foldable(item) && expanded) {
      event.preventDefault()
      onToggle(item.id)
    }
  }

  const count = items.length

  return (
    <nav aria-label={t('mindmap.outline.title')} className="flex min-h-0 flex-1 flex-col text-sm">
      <header className="flex items-center gap-1 border-b px-2 py-1.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('mindmap.outline.title')}
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t('mindmap.outline.count', { count })}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('mindmap.outline.expandAll')}
            title={t('mindmap.outline.expandAll')}
            onClick={onExpandAll}
          >
            <ChevronsUpDown className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('mindmap.outline.collapseAll')}
            title={t('mindmap.outline.collapseAll')}
            onClick={onCollapseAll}
          >
            <ChevronsDownUp className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('mindmap.outline.close')}
            title={t('mindmap.outline.close')}
            onClick={onClose}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </header>

      <div
        className="mindmap-scroll min-h-0 flex-1 overflow-y-auto px-1.5 py-1"
        title={t('mindmap.outline.dragHint')}
      >
        <ul className="space-y-px" onDragEnd={endDrag}>
          {rows.map((item) => {
            const hasChildren = foldable(item)
            const expanded = !collapsed.has(item.id)
            const selected = item.id === selectedId
            const indicator = drop?.id === item.id ? drop.position : null
            return (
              <li
                key={item.id}
                className={cn(
                  'group relative rounded-md',
                  indicator === 'in' && 'bg-accent/70 ring-1 ring-primary/50',
                )}
                onDragOver={(event) => handleDragOver(event, item)}
                onDragLeave={() => setDrop((current) => (current?.id === item.id ? null : current))}
                onDrop={(event) => handleDrop(event, item)}
              >
                {indicator === 'before' ? (
                  <span className="pointer-events-none absolute inset-x-1 -top-px h-0.5 rounded bg-primary" />
                ) : null}
                {indicator === 'after' ? (
                  <span className="pointer-events-none absolute inset-x-1 -bottom-px h-0.5 rounded bg-primary" />
                ) : null}
                <div
                  draggable={editingId !== item.id}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', item.id)
                    event.dataTransfer.effectAllowed = 'move'
                    setDragId(item.id)
                  }}
                  onDragEnd={endDrag}
                  className={cn(
                    'flex min-h-7 items-start gap-0.5 rounded-md py-0.5 pr-0.5 transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/70',
                    dragId === item.id && 'opacity-50',
                  )}
                >
                  {Array.from({ length: item.depth }, (_, level) => (
                    <span
                      key={level}
                      aria-hidden="true"
                      className="h-full w-3 shrink-0 border-l border-border/70"
                    />
                  ))}
                  {hasChildren ? (
                    <button
                      type="button"
                      className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      aria-expanded={expanded}
                      aria-label={
                        expanded
                          ? t('mindmap.outline.collapse', { text: item.text })
                          : t('mindmap.outline.expand', { text: item.text })
                      }
                      onClick={() => onToggle(item.id)}
                    >
                      {expanded ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5" />
                      )}
                    </button>
                  ) : (
                    <span aria-hidden="true" className="size-5 shrink-0" />
                  )}

                  {editingId === item.id ? (
                    <Input
                      autoFocus
                      aria-label={t('mindmap.outline.renameInput')}
                      value={draft}
                      className="h-6 min-w-0 flex-1 px-1.5 py-0 text-[13px]"
                      onChange={(event) => setDraft(event.target.value)}
                      onBlur={() => commitRename(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename(item)
                        if (event.key === 'Escape') setEditingId(null)
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      title={item.text}
                      className={cn(
                        'line-clamp-3 min-w-0 flex-1 break-words rounded px-1 py-0.5 text-left text-[13px] leading-snug focus-visible:outline-2 focus-visible:outline-ring',
                        selected ? 'font-medium' : 'font-normal',
                      )}
                      onClick={() => onSelect(item.id)}
                      onDoubleClick={() => startRename(item)}
                      onKeyDown={(event) => handleRowKey(event, item)}
                    >
                      {item.text || t('mindmap.outline.untitled')}
                    </button>
                  )}

                  <div className="flex h-6 shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={t('mindmap.outline.moveUp')}
                      title={t('mindmap.outline.moveUp')}
                      onClick={() => onMoveAdjacent(item.id, 'up')}
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={t('mindmap.outline.moveDown')}
                      title={t('mindmap.outline.moveDown')}
                      onClick={() => onMoveAdjacent(item.id, 'down')}
                    >
                      <ArrowDown className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={t('mindmap.outline.rename')}
                      title={t('mindmap.outline.rename')}
                      onClick={() => startRename(item)}
                    >
                      <Pencil className="size-3" />
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
