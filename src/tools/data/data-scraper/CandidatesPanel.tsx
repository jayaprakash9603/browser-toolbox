import { SparklesIcon, XIcon } from 'lucide-react'

import type { DetectCandidate } from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

interface Props {
  candidates: DetectCandidate[]
  selectedIndex: number
  onSelect: (index: number) => void
  onClose: () => void
}

export function CandidatesPanel({ candidates, selectedIndex, onSelect, onClose }: Props) {
  if (!candidates.length) return null
  return (
    <div className="space-y-2 rounded-xl border border-orange-200/70 bg-orange-50/50 p-2.5 dark:border-orange-900/50 dark:bg-orange-950/20">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
          <SparklesIcon className="size-3 text-orange-600" />
          Detected {candidates.length} data grid{candidates.length === 1 ? '' : 's'} on page
        </p>
        <Button type="button" size="icon-xs" variant="ghost" onClick={onClose} aria-label="Hide candidates">
          <XIcon />
        </Button>
      </div>
      <div className="grid gap-1.5">
        {candidates.map((c, i) => {
          const selected = i === selectedIndex
          return (
            <button
              key={`${c.rowSelector}-${i}`}
              type="button"
              onClick={() => onSelect(i)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg border bg-background p-2 text-left transition',
                selected ? 'border-orange-500 shadow-xs' : 'border-border hover:bg-muted/40',
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                    selected ? 'bg-orange-100 text-orange-700' : 'bg-muted text-muted-foreground',
                  )}
                >
                  #{i + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-px text-[9px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      {c.confidence}% match
                    </span>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-px text-[9px] uppercase text-muted-foreground">
                      {c.kind}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">{c.rowSelector}</p>
                  {c.preview?.[0] && (
                    <p className="truncate text-[10px] text-muted-foreground">
                      Preview: {Object.values(c.preview[0]).filter(Boolean).slice(0, 3).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              <p className="shrink-0 pl-2 text-right text-[10px] text-muted-foreground">
                <span className="font-semibold text-foreground">{c.rowCount}</span> rows ·{' '}
                <span className="font-semibold text-foreground">{c.columnCount}</span> cols
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
