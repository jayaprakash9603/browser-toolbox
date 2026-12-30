import { Layers, Link2, Maximize2, Plus, Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MindMapLayout } from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'

export type ToolbarAction =
  | 'add-topic'
  | 'add-sibling'
  | 'delete'
  | 'relate'
  | 'undo'
  | 'redo'
  | 'zoom-in'
  | 'zoom-out'
  | 'fit'
  | 'reset-zoom'
  | { layout: MindMapLayout }

const LAYOUTS: readonly MindMapLayout[] = ['side', 'right', 'left', 'down']

export function Toolbar({
  disabled,
  layout,
  onAction,
  trailing,
}: {
  disabled: boolean
  layout: MindMapLayout
  onAction: (action: ToolbarAction) => void
  /** Extra controls (import/export) rendered at the end of the bar. */
  trailing?: React.ReactNode
}) {
  const { t } = useTranslation()
  const iconButton = (label: string, icon: React.ReactNode, action: ToolbarAction) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onAction(action)}
    >
      {icon}
    </Button>
  )

  return (
    <div
      role="toolbar"
      aria-label={t('mindmap.toolbar.label')}
      className="flex flex-wrap items-center gap-1 border-b px-2 py-1"
    >
      {iconButton(t('mindmap.toolbar.addTopic'), <Plus className="size-4" />, 'add-topic')}
      {iconButton(
        t('mindmap.toolbar.addSibling'),
        <Plus className="size-4 rotate-90" />,
        'add-sibling',
      )}
      {iconButton(t('mindmap.toolbar.relate'), <Link2 className="size-4" />, 'relate')}
      {iconButton(t('mindmap.toolbar.delete'), <Trash2 className="size-4" />, 'delete')}
      <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      {iconButton(t('mindmap.toolbar.undo'), <Undo2 className="size-4" />, 'undo')}
      {iconButton(t('mindmap.toolbar.redo'), <Redo2 className="size-4" />, 'redo')}
      <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      {iconButton(t('mindmap.toolbar.zoomIn'), <ZoomIn className="size-4" />, 'zoom-in')}
      {iconButton(t('mindmap.toolbar.zoomOut'), <ZoomOut className="size-4" />, 'zoom-out')}
      {iconButton(t('mindmap.toolbar.fit'), <Maximize2 className="size-4" />, 'fit')}
      <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      <Layers className="size-4 text-muted-foreground" aria-hidden="true" />
      <label className="sr-only" htmlFor="mindmap-layout">
        {t('mindmap.toolbar.layout')}
      </label>
      <select
        id="mindmap-layout"
        className="h-8 rounded-md border bg-background px-2 text-sm"
        value={layout}
        disabled={disabled}
        onChange={(event) => onAction({ layout: event.target.value as MindMapLayout })}
      >
        {LAYOUTS.map((item) => (
          <option key={item} value={item}>
            {t(`mindmap.layout.${item}`)}
          </option>
        ))}
      </select>
      {trailing ? <div className="ml-auto flex items-center gap-1">{trailing}</div> : null}
    </div>
  )
}
