import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MindMapDashStyle, MindMapRelation } from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { MindMapSelect } from './MindMapSelect'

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
        <Label htmlFor="mindmap-relation-label">{t('mindmap.relation.label')}</Label>
        <Input
          id="mindmap-relation-label"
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
        <Label htmlFor="mindmap-relation-arrows">{t('mindmap.relation.direction')}</Label>
        <MindMapSelect
          id="mindmap-relation-arrows"
          value={relation.arrows}
          disabled={disabled}
          triggerClassName="w-full"
          options={[
            { value: 'end', label: t('mindmap.relation.arrowEnd') },
            { value: 'both', label: t('mindmap.relation.arrowBoth') },
          ]}
          onValueChange={(value) => onPatch({ arrows: value as MindMapRelation['arrows'] })}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="mindmap-relation-dash">{t('mindmap.relation.line')}</Label>
        <MindMapSelect
          id="mindmap-relation-dash"
          value={relation.dash}
          disabled={disabled}
          triggerClassName="w-full"
          options={DASHES.map((dash) => ({
            value: dash,
            label: t(`mindmap.relation.dash.${dash}`),
          }))}
          onValueChange={(value) => onPatch({ dash: value as MindMapDashStyle })}
        />
      </div>

      <Button type="button" variant="destructive" size="sm" disabled={disabled} onClick={onDelete}>
        {t('mindmap.relation.delete')}
      </Button>
    </section>
  )
}
