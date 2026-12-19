import { useState } from 'react'

import { Button } from '@msim/components/ui/button'

import { createId, type WebNoteChecklistItem } from '@/core/webNotes'
import { cn } from '@/shared/utils/cn'

import { copy } from './copy'

export function checklistProgress(items: WebNoteChecklistItem[] | undefined): { done: number; total: number } {
  const list = items ?? []
  return { done: list.filter((item) => item.done).length, total: list.length }
}

export function NoteChecklist({
  items,
  onChange,
}: {
  items: WebNoteChecklistItem[]
  onChange: (items: WebNoteChecklistItem[]) => void
}) {
  const [draft, setDraft] = useState('')

  const addItem = () => {
    const text = draft.trim()
    if (!text) return
    onChange([...items, { id: createId('item'), text, done: false }])
    setDraft('')
  }

  const toggleItem = (id: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)))
  }

  const removeItem = (id: string) => {
    onChange(items.filter((item) => item.id !== id))
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-2 text-[0.8125rem]">
          <input
            type="checkbox"
            className="mt-0.5 size-3.5 shrink-0 cursor-pointer accent-current"
            checked={item.done}
            aria-label={item.text}
            onChange={() => toggleItem(item.id)}
          />
          <span className={cn('min-w-0 flex-1 break-words', item.done && 'text-muted-foreground line-through')}>
            {item.text}
          </span>
          <button
            type="button"
            className="text-muted-foreground hover:text-destructive text-xs leading-none"
            aria-label={copy.delete}
            onClick={() => removeItem(item.id)}
          >
            ×
          </button>
        </div>
      ))}
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          addItem()
        }}
      >
        <input
          className="bg-card h-7 min-w-0 flex-1 rounded-md border px-2 text-xs outline-none focus:ring-1"
          value={draft}
          placeholder={copy.checklistPlaceholder}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={!draft.trim()}>
          {copy.checklistAdd}
        </Button>
      </form>
    </div>
  )
}
