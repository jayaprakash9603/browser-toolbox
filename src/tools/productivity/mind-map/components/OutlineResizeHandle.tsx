import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { OUTLINE_WIDTH, clampOutlineWidth } from '../outlineWidth'

const KEY_STEP = 16

/**
 * Right edge of the outline sidebar. Drag to resize, arrow keys when focused, double-click to
 * reset. Hidden below the md breakpoint, where the outline is an overlay with a fixed width.
 */
export function OutlineResizeHandle({
  width,
  onChange,
}: {
  width: number
  onChange: (width: number) => void
}) {
  const { t } = useTranslation()
  const drag = useRef<{ startX: number; startWidth: number } | null>(null)

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('mindmap.outline.resize')}
      aria-valuemin={OUTLINE_WIDTH.min}
      aria-valuemax={OUTLINE_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      title={t('mindmap.outline.resizeHint')}
      className="absolute inset-y-0 right-0 z-20 hidden w-1.5 cursor-col-resize touch-none transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-none md:block"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { startX: event.clientX, startWidth: width }
      }}
      onPointerMove={(event) => {
        if (!drag.current) return
        onChange(clampOutlineWidth(drag.current.startWidth + event.clientX - drag.current.startX))
      }}
      onPointerUp={(event) => {
        drag.current = null
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
      }}
      onDoubleClick={() => onChange(OUTLINE_WIDTH.default)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault()
          onChange(clampOutlineWidth(width - KEY_STEP))
        } else if (event.key === 'ArrowRight') {
          event.preventDefault()
          onChange(clampOutlineWidth(width + KEY_STEP))
        }
      }}
    />
  )
}
