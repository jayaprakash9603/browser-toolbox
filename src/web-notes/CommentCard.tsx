import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { Button } from '@msim/components/ui/button'
import { Textarea } from '@msim/components/ui/textarea'
import {
  CheckCircleIcon,
  CheckSquareIcon,
  CopyIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PinIcon,
  RefreshCwIcon,
  ReplyIcon,
  TrashIcon,
} from 'lucide-react'

import { DEFAULT_TAGS, HIGHLIGHT_COLORS, relativeTime, type WebNoteComment, type WebNoteSettings } from '@/core/webNotes'
import { cn } from '@/shared/utils/cn'

import { copy } from './copy'
import { NoteChecklist, checklistProgress } from './NoteChecklist'

const MENU_WIDTH = 224

function useCommentMenuPlacement(open: boolean, anchorRef: RefObject<HTMLButtonElement | null>) {
  const [placement, setPlacement] = useState<{ top: number; left: number; maxHeight: number } | null>(null)

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) {
      setPlacement(null)
      return
    }
    const update = () => {
      const anchor = anchorRef.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const margin = 8
      const spaceBelow = window.innerHeight - rect.bottom - margin
      const spaceAbove = rect.top - margin
      const openBelow = spaceBelow >= 180 || spaceBelow >= spaceAbove
      const maxHeight = Math.min(360, openBelow ? spaceBelow : spaceAbove)
      const top = openBelow ? rect.bottom + 4 : Math.max(margin, rect.top - maxHeight - 4)
      const left = Math.max(margin, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - margin))
      setPlacement({ top, left, maxHeight: Math.max(120, maxHeight) })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, anchorRef])

  return placement
}

export function CommentCard({
  comment,
  settings,
  active,
  hovered,
  menuOpen,
  editing,
  editDraft,
  expanded,
  replyDraft,
  onSelect,
  onToggleMenu,
  onStartEdit,
  onEditDraft,
  onSaveEdit,
  onCancelEdit,
  onMutate,
  onDelete,
  onReattach,
  onReplyDraft,
  onReply,
  onToggleExpand,
}: {
  comment: WebNoteComment
  settings: WebNoteSettings
  active: boolean
  hovered: boolean
  menuOpen: boolean
  editing: boolean
  editDraft: string
  expanded: boolean
  replyDraft: string
  onSelect: () => void
  onToggleMenu: () => void
  onStartEdit: () => void
  onEditDraft: (value: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onMutate: (op: string, extra?: Record<string, unknown>) => void
  onDelete: () => void
  onReattach: () => void
  onReplyDraft: (value: string) => void
  onReply: () => void
  onToggleExpand: () => void
}) {
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuPlacement = useCommentMenuPlacement(menuOpen, menuButtonRef)
  const menuPortal = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.wn') : null
  const isNote = comment.type !== 'text'
  const progress = checklistProgress(comment.checklist)

  const menuChrome = menuOpen && menuPlacement ? (
    <div
      className="border-border bg-popover scrollbar-thin fixed z-[70] w-56 rounded-lg border p-1 shadow-lg"
      data-wn-ui="menu"
      role="menu"
      aria-label="Comment options"
      style={{
        top: menuPlacement.top,
        left: menuPlacement.left,
        maxHeight: menuPlacement.maxHeight,
        overflowY: 'auto',
      }}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-start"
        onClick={onStartEdit}
      >
        <PencilIcon />
        {copy.edit}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-start"
        onClick={() => onMutate(comment.isPinned ? 'unpin' : 'pin')}
      >
        <PinIcon />
        {comment.isPinned ? copy.unpin : copy.pin}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-start"
        onClick={() => {
          void navigator.clipboard.writeText(comment.content)
          onToggleMenu()
        }}
      >
        <CopyIcon />
        {copy.copy}
      </Button>
      {comment.needsReattach ? (
        <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={onReattach}>
          <RefreshCwIcon />
          {copy.reattach}
        </Button>
      ) : null}
      <div className="bg-border mx-1 my-1 h-px" />
      <p className="text-muted-foreground px-2 py-1 text-[0.6875rem] font-medium">Highlight Color</p>
      <div className="flex flex-wrap gap-1.5 px-2 py-1">
        {HIGHLIGHT_COLORS.map((color) => (
          <button
            key={color.id}
            type="button"
            className={cn(
              'size-5 rounded-full border border-black/10',
              comment.color === color.value && 'ring-ring ring-2 ring-offset-1',
            )}
            style={{ background: color.value }}
            title={color.label}
            aria-label={`Highlight color ${color.label}`}
            onClick={() => onMutate('color', { color: color.value })}
          />
        ))}
      </div>
      <div className="bg-border mx-1 my-1 h-px" />
      <p className="text-muted-foreground px-2 py-1 text-[0.6875rem] font-medium">Tags</p>
      <div className="flex flex-wrap gap-1 px-2 py-1">
        {DEFAULT_TAGS.map((tag) => {
          const isSelected = comment.tags.includes(tag)
          return (
            <Button
              key={tag}
              type="button"
              variant={isSelected ? 'twoTone' : 'plain'}
              size="sm"
              className="h-6 rounded-full px-2 text-[0.6875rem]"
              onClick={() => {
                const tags = isSelected ? comment.tags.filter((item) => item !== tag) : [...comment.tags, tag]
                onMutate('tags', { tags })
              }}
            >
              {tag}
            </Button>
          )
        })}
      </div>
      <div className="bg-border mx-1 my-1 h-px" />
      <Button type="button" variant="ghost" size="sm" className="text-destructive w-full justify-start" onClick={onDelete}>
        <TrashIcon />
        {copy.delete}
      </Button>
    </div>
  ) : null

  return (
    <article
      className={cn(
        'border-border/70 bg-card relative cursor-pointer space-y-2 rounded-xl border p-3 shadow-sm transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none',
        active && 'border-primary ring-ring/30 ring-2',
        hovered && !active && 'border-primary/40',
        comment.status === 'resolved' && 'opacity-80',
        settings.cardDensity === 'comfortable' && 'p-4',
      )}
      onClick={onSelect}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {settings.showAuthorAvatar ? (
            <span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold">
              {comment.author.initials}
            </span>
          ) : null}
          <strong className="truncate text-[0.8125rem]">{comment.author.name}</strong>
          {comment.isPinned ? <PinIcon className="text-primary size-3.5 shrink-0" /> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-muted-foreground text-[0.6875rem]">{relativeTime(comment.createdAt)}</span>
          <Button
            ref={menuButtonRef}
            type="button"
            variant={menuOpen ? 'twoTone' : 'plain'}
            size="icon-sm"
            className="rounded-full"
            aria-label="More options"
            title="More options"
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.stopPropagation()
              onToggleMenu()
            }}
          >
            <MoreHorizontalIcon />
          </Button>
        </div>
      </header>

      {comment.selectedText ? (
        <blockquote className="border-primary/30 bg-primary/5 text-muted-foreground scrollbar-thin max-h-24 overflow-y-auto rounded-md border-l-2 px-2 py-1 text-xs">
          “{comment.selectedText}”
        </blockquote>
      ) : null}

      {editing ? (
        <div className="space-y-2" onClick={(event) => event.stopPropagation()}>
          <Textarea
            rows={3}
            className="bg-card scrollbar-thin max-h-32 min-h-16 resize-none overflow-y-auto text-xs"
            value={editDraft}
            autoFocus
            onChange={(event) => onEditDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onCancelEdit()
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && editDraft.trim()) onSaveEdit()
            }}
          />
          <div className="flex justify-end gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={onCancelEdit}>
              {copy.cancel}
            </Button>
            <Button type="button" size="sm" disabled={!editDraft.trim()} onClick={onSaveEdit}>
              {copy.save}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-foreground scrollbar-thin max-h-40 overflow-y-auto text-[0.8125rem] leading-relaxed">
          {comment.content}
        </p>
      )}

      {comment.needsReattach ? <p className="text-warning text-xs">{copy.needsReattach}</p> : null}

      {comment.tags.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {comment.tags.map((tag) => (
            <span
              key={tag}
              className="border-border bg-muted text-muted-foreground rounded-full border px-2 py-0.5 text-[0.6875rem]"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {menuChrome && menuPortal ? createPortal(menuChrome, menuPortal) : null}

      {expanded && isNote ? (
        <div className="border-border border-l-2 pl-2.5" onClick={(event) => event.stopPropagation()}>
          <NoteChecklist items={comment.checklist ?? []} onChange={(checklist) => onMutate('checklist', { checklist })} />
        </div>
      ) : null}

      {expanded && !isNote ? (
        <div className="border-border space-y-2 border-l-2 pl-2.5" onClick={(event) => event.stopPropagation()}>
          {comment.replies.map((reply) => (
            <div key={reply.id} className="bg-muted/50 space-y-1 rounded-lg border px-2 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="bg-primary/10 text-primary flex size-5 items-center justify-center rounded-full text-[9px] font-semibold">
                    {reply.author.initials}
                  </span>
                  <strong className="text-xs">{reply.author.name}</strong>
                </div>
                <span className="text-muted-foreground text-[0.6875rem]">{relativeTime(reply.createdAt)}</span>
              </div>
              <p className="text-[0.8125rem] leading-relaxed">{reply.content}</p>
            </div>
          ))}
          <form
            className="bg-muted/40 space-y-2 rounded-lg border p-2"
            onSubmit={(event) => {
              event.preventDefault()
              onReply()
            }}
          >
            <Textarea
              rows={2}
              className="bg-card scrollbar-thin max-h-28 min-h-12 resize-none overflow-y-auto text-xs"
              value={replyDraft}
              onChange={(event) => onReplyDraft(event.target.value)}
              placeholder={copy.reply}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && replyDraft.trim()) {
                  event.preventDefault()
                  onReply()
                }
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-[0.625rem]">Ctrl+Enter</span>
              <div className="flex gap-1.5">
                <Button type="button" variant="outline" size="sm" onClick={onToggleExpand}>
                  {copy.cancel}
                </Button>
                <Button type="submit" size="sm" disabled={!replyDraft.trim()}>
                  {copy.reply}
                </Button>
              </div>
            </div>
          </form>
        </div>
      ) : null}

      <footer className="flex items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={(event) => {
            event.stopPropagation()
            onToggleExpand()
          }}
        >
          {isNote ? <CheckSquareIcon /> : <ReplyIcon />}{' '}
          {isNote ? `${copy.checklist} (${progress.done}/${progress.total})` : `${copy.reply} (${comment.replies.length})`}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn('h-7 px-2 text-xs', comment.status === 'resolved' && 'text-success')}
          onClick={(event) => {
            event.stopPropagation()
            onMutate(comment.status === 'resolved' ? 'reopen' : 'resolve')
          }}
        >
          <CheckCircleIcon /> {comment.status === 'resolved' ? copy.reopen : isNote ? copy.done : copy.resolve}
        </Button>
      </footer>
    </article>
  )
}
