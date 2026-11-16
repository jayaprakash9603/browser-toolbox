import { MousePointerClickIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getOrCreatePageDrawing, openDrawPage, type DrawDrawing } from '@/core/draw'
import { Button } from '@/shared/components/ui/button'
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
      <div className="one-panel-draw-overlay-bar">
        <Button
          type="button"
          size="xs"
          variant="secondary"
          className="min-h-8 rounded-full"
          onClick={() => postToPage('clickThrough', { on: true })}
        >
          <MousePointerClickIcon />
          {t('draw.clickPage')}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="secondary"
          className="min-h-8 rounded-full"
          onClick={() => void openDrawPage(drawing.id)}
        >
          {t('draw.openTab')}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="secondary"
          className="min-h-8 rounded-full"
          onClick={() => postToPage('close')}
        >
          <XIcon />
          {t('draw.closeOverlay')}
        </Button>
      </div>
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
