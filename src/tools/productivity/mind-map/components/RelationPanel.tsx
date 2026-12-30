import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MindMapDashStyle, MindMapRelation } from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'

export interface RelationPanelModel {
  id: string
  fromText: string
  toText: string
  label: string
  arrows: MindMapRelation['arrows']
  dash: MindMapDashStyle
}

const DASHES: readonly MindMapDashStyle[] = ['solid', 'dashed', 'dotted']
const MAX_LABEL = 80

/** Editor for the selected relationship arrow: label, direction, line style, and delete. */
export function RelationPanel({
  relation,
  disabled,
  onPatch,
  onDelete,
}: {
  relation: RelationPanelModel
  disabled: boolean
  onPatch: (patch: Partial<Pick<MindMapRelation, 'label' | 'arrows' | 'dash'>>) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [label, setLabel] = useState(relation.label)

  return (
    <section aria-label={t('mindmap.relation.title')} className="space-y-4 p-3 text-sm">
      <h2 className="font-semibold">{t('mindmap.relation.title')}</h2>
      <p className="text-xs text-muted-foreground">
        {t('mindmap.relation.endpoints', { from: relation.fromText, to: relation.toText })}
      </p>

      <div className="space-y-1">
        <label htmlFor="mindmap-relation-label" className="font-medium">
          {t('mindmap.relation.label')}
        </label>
        <input
          id="mindmap-relation-label"
          className="h-8 w-full rounded-md border bg-background px-2"
          value={label}
          maxLength={MAX_LABEL}
          disabled={disabled}
          onChange={(event) => setLabel(event.target.value)}
          onBlur={() => {
            if (label !== relation.label) onPatch({ label: label.trim().slice(0, MAX_LABEL) })
          }}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-relation-arrows" className="font-medium">
          {t('mindmap.relation.direction')}
        </label>
        <select
          id="mindmap-relation-arrows"
          className="h-8 w-full rounded-md border bg-background px-2"
          value={relation.arrows}
          disabled={disabled}
          onChange={(event) => onPatch({ arrows: event.target.value as MindMapRelation['arrows'] })}
        >
          <option value="end">{t('mindmap.relation.arrowEnd')}</option>
          <option value="both">{t('mindmap.relation.arrowBoth')}</option>
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-relation-dash" className="font-medium">
          {t('mindmap.relation.line')}
        </label>
        <select
          id="mindmap-relation-dash"
          className="h-8 w-full rounded-md border bg-background px-2"
          value={relation.dash}
          disabled={disabled}
          onChange={(event) => onPatch({ dash: event.target.value as MindMapDashStyle })}
        >
          {DASHES.map((dash) => (
            <option key={dash} value={dash}>
              {t(`mindmap.relation.dash.${dash}`)}
            </option>
          ))}
        </select>
      </div>

      <Button type="button" variant="destructive" size="sm" disabled={disabled} onClick={onDelete}>
        {t('mindmap.relation.delete')}
      </Button>
    </section>
  )
}
