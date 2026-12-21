import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { FRAMEWORK_LABELS, RANK_MODES, type FrameworkId } from '@/core/engines/selector-studio'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Switch } from '@/shared/components/ui/switch'
import { cn } from '@/shared/utils/cn'

import type { SelectorStudioModel } from '../useSelectorStudio'

import { AttributePriorityEditor } from './AttributePriorityEditor'
import { PomTemplatesEditor } from './PomTemplatesEditor'

function InspectorRow({
  label,
  description,
  htmlFor,
  children,
  className,
}: {
  label: string
  description?: string
  htmlFor?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-3 border-b border-border/60 px-3 py-2.5 last:border-b-0',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <Label htmlFor={htmlFor} className="text-[11px] font-medium leading-snug">
          {label}
        </Label>
        {description && (
          <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  )
}

/** Shared enable / sync / rank controls (Elements sidebar + optional panels). */
export function StudioSettingsControls({
  model,
  layout = 'inspector',
}: {
  model: SelectorStudioModel
  layout?: 'inspector' | 'stacked'
}) {
  const { t } = useTranslation()
  const { settings } = model
  const stacked = layout === 'stacked'

  const toggleRow = (
    id: string,
    label: string,
    description: string | undefined,
    checked: boolean,
    onCheckedChange: (value: boolean) => void,
    disabled?: boolean,
  ) => {
    if (stacked) {
      return (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Label htmlFor={id} className="text-xs font-medium leading-snug">
              {label}
            </Label>
            {description && (
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{description}</p>
            )}
          </div>
          <Switch
            id={id}
            checked={checked}
            disabled={disabled}
            onCheckedChange={onCheckedChange}
            aria-label={label}
          />
        </div>
      )
    }
    return (
      <InspectorRow label={label} description={description} htmlFor={id}>
        <Switch
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
          aria-label={label}
        />
      </InspectorRow>
    )
  }

  const selectBlock = (label: string, select: ReactNode) => {
    if (stacked) {
      return (
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted-foreground">{label}</span>
          {select}
        </label>
      )
    }
    return (
      <div className="border-b border-border/60 px-2.5 py-2 last:border-b-0">
        <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
        <div className="mt-1.5">{select}</div>
      </div>
    )
  }

  /** Label plus free-form content, laid out like selectBlock. Used by the list and template editors. */
  const fieldBlock = (label: string, content: ReactNode) => {
    if (stacked) {
      return (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted-foreground">{label}</span>
          {content}
        </div>
      )
    }
    return (
      <div className="border-b border-border/60 px-2.5 py-2 last:border-b-0">
        <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
        <div className="mt-1.5 flex flex-col gap-2">{content}</div>
      </div>
    )
  }

  return (
    <>
      {toggleRow(
        'studio-enabled',
        t('studio.panel.enabled'),
        t('studio.panel.enabledHelp'),
        settings.enabled,
        (checked) => void model.patchSettings({ enabled: checked }),
      )}
      {toggleRow(
        'studio-live-sync',
        t('studio.panel.liveSync'),
        t('studio.panel.liveSyncHelp'),
        settings.livePageSync,
        (checked) => void model.patchSettings({ livePageSync: checked }),
        !settings.enabled,
      )}
      {toggleRow(
        'studio-auto-highlight',
        t('studio.autoHighlight'),
        undefined,
        settings.autoHighlight,
        (checked) => void model.patchSettings({ autoHighlight: checked }),
        !settings.enabled,
      )}
      {selectBlock(
        t('studio.rank'),
        <Select
          value={settings.rankMode}
          disabled={!settings.enabled}
          onValueChange={(value) => void model.setRankMode(value as (typeof RANK_MODES)[number])}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANK_MODES.map((mode) => (
              <SelectItem key={mode} value={mode}>
                {t(`studio.rank.${mode}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>,
      )}
      {selectBlock(
        t('studio.defaultFramework'),
        <Select
          value={settings.defaultFramework}
          disabled={!settings.enabled}
          onValueChange={(value) => void model.patchSettings({ defaultFramework: value as FrameworkId })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(FRAMEWORK_LABELS).map(([id, label]) => (
              <SelectItem key={id} value={id}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>,
      )}
      {fieldBlock(
        t('studio.priority.title'),
        <>
          <AttributePriorityEditor
            value={settings.attributePriority}
            disabled={!settings.enabled}
            onChange={(next) => void model.setAttributePriority(next)}
          />
          <p className="text-[10px] leading-snug text-muted-foreground">
            {t('studio.priority.help')}
          </p>
        </>,
      )}
      <div
        className={stacked ? undefined : 'border-b border-border/60 px-2.5 py-2 last:border-b-0'}
      >
        <PomTemplatesEditor
          value={settings.pomTemplates}
          onChange={(next) => void model.patchSettings({ pomTemplates: next })}
        />
      </div>
    </>
  )
}
