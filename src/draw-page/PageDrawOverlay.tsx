import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getOrCreatePageDrawing, openDrawPage, type DrawDrawing } from '@/core/draw'
import { DrawCanvas } from '@/tools/design/draw/DrawCanvas'

const PAGE_DRAW_MESSAGE = 'one-panel-page-draw'

function postToPage(action: 'close' | 'clickThrough', extra?: { on?: boolean }): void {
  window.parent.postMessage({ source: PAGE_DRAW_MESSAGE, action, ...extra }, '*')
}

export function PageDrawOverlay() {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const pageKey = params.get('pageKey') ?? ''
  const title = params.get('title') ?? ''
  const [drawing, setDrawing] = useState<DrawDrawing | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void getOrCreatePageDrawing(pageKey, title).then((next) => {
      if (!cancelled) setDrawing(next)
    })
    return () => {
      cancelled = true
    }
  }, [pageKey, title])

  if (drawing === undefined) {
    return (
      <div className="one-panel-draw-overlay grid h-full place-items-center text-xs text-muted-foreground">
        {t('nav.loading')}
      </div>
    )
  }

  if (!drawing) {
    return (
      <div className="one-panel-draw-overlay grid h-full place-items-center p-6 text-center">
        <p className="text-sm text-muted-foreground">{t('draw.notFound')}</p>
      </div>
    )
  }

  return (
    <div className="one-panel-draw-overlay">
      <DrawCanvas
        key={drawing.id}
        drawingId={drawing.id}
        overlay
        onClickPage={() => postToPage('clickThrough', { on: true })}
        onCloseOverlay={() => postToPage('close')}
        onOpenTab={() => void openDrawPage(drawing.id)}
      />
    </div>
  )
}
