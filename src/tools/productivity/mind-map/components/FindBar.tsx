import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

/** Find-in-map bar. The editor owns the matches; this component only reports input and steps. */
export function FindBar({
  query,
  matchCount,
  activeIndex,
  onQueryChange,
  onStep,
  onClose,
}: {
  query: string
  matchCount: number
  activeIndex: number
  onQueryChange: (value: string) => void
  onStep: (delta: 1 | -1) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const status =
    query.trim() === ''
      ? ''
      : matchCount === 0
        ? t('mindmap.find.none')
        : t('mindmap.find.position', { current: activeIndex + 1, total: matchCount })

  return (
    <div role="search" className="flex items-center gap-1 border-b bg-muted/40 px-2 py-1 text-sm">
      <Input
        ref={inputRef}
        type="search"
        aria-label={t('mindmap.find.label')}
        placeholder={t('mindmap.find.placeholder')}
        className="h-7 min-w-0 flex-1 px-2 text-xs"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onStep(event.shiftKey ? -1 : 1)
          if (event.key === 'Escape') onClose()
        }}
      />
      <span className="whitespace-nowrap text-xs text-muted-foreground" aria-live="polite">
        {status}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('mindmap.find.previous')}
        disabled={matchCount === 0}
        onClick={() => onStep(-1)}
      >
        <ChevronUp className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('mindmap.find.next')}
        disabled={matchCount === 0}
        onClick={() => onStep(1)}
      >
        <ChevronDown className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('mindmap.find.close')}
        onClick={onClose}
      >
        <X className="size-4" />
      </Button>
    </div>
  )
}
