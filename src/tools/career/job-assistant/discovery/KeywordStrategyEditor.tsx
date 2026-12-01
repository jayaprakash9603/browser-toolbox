import { CheckIcon, Loader2Icon, PlusIcon, SparklesIcon, XIcon } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

import { JA_CARD_CLASSES } from '../layout/tokens'
import type { KeywordStrategy } from './api'

type ChipFieldKey =
  | 'primary_titles'
  | 'alternative_titles'
  | 'required_skills'
  | 'preferred_skills'
  | 'excluded_keywords'
  | 'location_queries'
  | 'boolean_queries'

const FIELDS: Array<{ key: ChipFieldKey; label: string; placeholder: string }> = [
  { key: 'primary_titles', label: 'Primary Titles', placeholder: 'Add title (e.g. Senior Backend Engineer)' },
  { key: 'alternative_titles', label: 'Alternative Titles', placeholder: 'Add alias (e.g. Platform Engineer)' },
  { key: 'required_skills', label: 'Required Skills', placeholder: 'Add skill (e.g. Python)' },
  { key: 'preferred_skills', label: 'Preferred Skills', placeholder: 'Add bonus skill (e.g. Kubernetes)' },
  { key: 'excluded_keywords', label: 'Excluded Keywords', placeholder: 'Exclude (e.g. Intern, Unpaid)' },
  { key: 'location_queries', label: 'Locations', placeholder: 'Add location (e.g. Bengaluru, Remote)' },
  { key: 'boolean_queries', label: 'Boolean Search Strings', placeholder: '("Python" AND "FastAPI")' },
]

export function KeywordStrategyEditor({
  strategy,
  onChange,
  onGenerateAi,
  onSave,
  generating,
  saving,
  canSave,
}: {
  strategy: KeywordStrategy
  onChange: (next: KeywordStrategy) => void
  onGenerateAi: () => void
  onSave: () => void
  generating?: boolean
  saving?: boolean
  canSave?: boolean
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const addChip = (key: ChipFieldKey) => {
    const raw = (drafts[key] ?? '').trim()
    if (!raw) return
    const existing = strategy[key] ?? []
    if (!existing.some((x) => x.toLowerCase() === raw.toLowerCase())) {
      onChange({ ...strategy, [key]: [...existing, raw] })
    }
    setDrafts((prev) => ({ ...prev, [key]: '' }))
  }

  const removeChip = (key: ChipFieldKey, idx: number) => {
    const next = [...(strategy[key] ?? [])]
    next.splice(idx, 1)
    onChange({ ...strategy, [key]: next })
  }

  return (
    <div className={`${JA_CARD_CLASSES} space-y-3 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="text-xs font-semibold">AI Keyword Strategy</h3>
            <Badge variant="outline" className="h-4 px-1 text-xs">
              {strategy.source_mode || 'deterministic'}
            </Badge>
            {strategy.approved ? (
              <Badge
                variant="secondary"
                className="h-4 bg-emerald-500/15 px-1 text-xs text-emerald-700 dark:text-emerald-300"
              >
                Approved
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Review, edit, or regenerate expanded titles, skills, exclusions, and boolean queries before searching.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1 text-xs"
            disabled={generating}
            onClick={onGenerateAi}
          >
            {generating ? (
              <Loader2Icon className="size-3 animate-spin" aria-hidden />
            ) : (
              <SparklesIcon className="size-3" aria-hidden />
            )}
            AI Expand Keywords
          </Button>
          {canSave ? (
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={saving}
              onClick={onSave}
            >
              {saving ? (
                <Loader2Icon className="size-3 animate-spin" aria-hidden />
              ) : (
                <CheckIcon className="size-3" aria-hidden />
              )}
              Save Strategy
            </Button>
          ) : null}
        </div>
      </div>

      {strategy.reasoning ? (
        <p className="rounded-md bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
          {strategy.reasoning}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(({ key, label, placeholder }) => {
          const chips = strategy[key] ?? []
          return (
            <div
              key={key}
              className={`space-y-1.5 ${key === 'boolean_queries' ? 'sm:col-span-2' : ''}`}
            >
              <span className="text-xs font-medium">{label}</span>
              <div className="flex flex-wrap gap-1">
                {chips.map((item, idx) => (
                  <Badge
                    key={`${key}-${idx}`}
                    variant={key === 'excluded_keywords' ? 'destructive' : 'secondary'}
                    className="gap-1 pr-1 text-xs font-normal"
                  >
                    <span className={key === 'boolean_queries' ? 'font-mono text-xs' : ''}>
                      {item}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      onClick={() => removeChip(key, idx)}
                      className="rounded-full p-0.5 hover:bg-black/15 dark:hover:bg-white/15"
                    >
                      <XIcon className="size-2.5" aria-hidden />
                    </button>
                  </Badge>
                ))}
              </div>
              <div className="flex gap-1">
                <Input
                  className="h-8 text-xs"
                  placeholder={placeholder}
                  value={drafts[key] ?? ''}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addChip(key)
                    }
                  }}
                />
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className="size-7 shrink-0"
                  aria-label={`Add ${label}`}
                  onClick={() => addChip(key)}
                >
                  <PlusIcon className="size-3" aria-hidden />
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
