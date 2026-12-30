import { Maximize2, Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'
import { Separator } from '@/shared/components/ui/separator'
import { cn } from '@/shared/utils/cn'

export type ZoomAction = 'zoom-in' | 'zoom-out' | 'fit' | 'reset-zoom'

/**
 * Floating zoom group in the bottom-right corner of the canvas, in the same position as the zoom
 * controls in Excalidraw. The percentage shows the current scale; a click resets it to 100%.
 */
export function ZoomControls({
  scale,
  disabled,
  onAction,
  className,
}: {
  scale: number
  disabled: boolean
  onAction: (action: ZoomAction) => void
  className?: string
}) {
  const { t } = useTranslation()
  const percent = Math.round(scale * 100)

  return (
    <div
      role="group"
      aria-label={t('mindmap.zoom.label')}
      className={cn(
        'absolute right-3 bottom-3 z-10 flex items-center gap-0.5 rounded-lg border bg-background p-1 shadow-sm',
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('mindmap.toolbar.zoomOut')}
        title={t('mindmap.toolbar.zoomOut')}
        disabled={disabled}
        onClick={() => onAction('zoom-out')}
      >
        <Minus className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 min-w-14 px-2 font-mono text-xs tabular-nums"
        aria-label={t('mindmap.zoom.reset', { percent })}
        title={t('mindmap.zoom.reset', { percent })}
        disabled={disabled}
        onClick={() => onAction('reset-zoom')}
      >
        {percent}%
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('mindmap.toolbar.zoomIn')}
        title={t('mindmap.toolbar.zoomIn')}
        disabled={disabled}
        onClick={() => onAction('zoom-in')}
      >
        <Plus className="size-4" />
      </Button>
      <Separator orientation="vertical" className="mx-0.5 h-5" />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('mindmap.toolbar.fit')}
        title={t('mindmap.toolbar.fit')}
        disabled={disabled}
        onClick={() => onAction('fit')}
      >
        <Maximize2 className="size-4" />
      </Button>
    </div>
  )
}
