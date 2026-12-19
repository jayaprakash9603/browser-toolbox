import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { isValidAttributeName, normalizeAttributeName } from '@/core/engines/selector-studio'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

const ICON_BUTTON =
  'flex size-4 items-center justify-center rounded text-[11px] leading-none text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35'

/**
 * Ordered attribute pills for LetXPath. The first attribute the element has wins the default pick, so the order is
 * the setting: the arrows reorder, × removes. The list always keeps at least one attribute.
 */
export function AttributePriorityEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: readonly string[]
  onChange: (next: string[]) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const name = normalizeAttributeName(draft)
  const invalid = name !== '' && !isValidAttributeName(name)
  const duplicate = name !== '' && !invalid && value.includes(name)
  const canAdd = name !== '' && !invalid && !duplicate && !disabled

  const move = (from: number, to: number) => {
    const next = [...value]
    const [moved] = next.splice(from, 1)
    if (moved === undefined) return
    next.splice(to, 0, moved)
    onChange(next)
  }

  const remove = (index: number) => {
    if (value.length <= 1) return
    onChange(value.filter((_, position) => position !== index))
  }

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canAdd) return
    onChange([...value, name])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-wrap gap-1.5" aria-label={t('studio.priority.list')}>
        {value.map((attribute, index) => (
          <li
            key={attribute}
            className="flex items-center gap-0.5 rounded-md border bg-background py-0.5 pr-0.5 pl-1.5 text-[11px]"
          >
            <span className="font-mono text-[#202124]">{attribute}</span>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={t('studio.priority.moveUp', { name: attribute })}
              title={t('studio.priority.moveUp', { name: attribute })}
              disabled={disabled || index === 0}
              onClick={() => move(index, index - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={t('studio.priority.moveDown', { name: attribute })}
              title={t('studio.priority.moveDown', { name: attribute })}
              disabled={disabled || index === value.length - 1}
              onClick={() => move(index, index + 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={t('studio.priority.remove', { name: attribute })}
              title={t('studio.priority.remove', { name: attribute })}
              disabled={disabled || value.length <= 1}
              onClick={() => remove(index)}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <form className="flex items-center gap-1.5" onSubmit={add}>
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('studio.priority.placeholder')}
          aria-label={t('studio.priority.addLabel')}
          aria-invalid={invalid || duplicate}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          className="h-7 min-w-0 flex-1 px-2 font-mono text-[11px]"
        />
        <Button type="submit" size="xs" variant="outline" disabled={!canAdd}>
          {t('studio.priority.add')}
        </Button>
      </form>
      {(invalid || duplicate) && (
        <p className="text-[10px] leading-snug text-destructive">
          {invalid ? t('studio.priority.invalid') : t('studio.priority.duplicate')}
        </p>
      )}
    </div>
  )
}
