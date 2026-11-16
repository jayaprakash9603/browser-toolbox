import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getOrCreatePageDrawing, openDrawPage, type DrawDrawing } from '@/core/draw'
import { DrawCanvas } from '@/tools/design/draw/DrawCanvas'
import { usePageDrawSeeThrough } from '@/tools/design/draw/usePageDrawSeeThrough'
import { cn } from '@/shared/utils/cn'

const PAGE_DRAW_MESSAGE = 'one-panel-page-draw'

function postToPage(action: 'close' | 'clickThrough' | 'seeThrough', extra?: { on?: boolean }): void {
  window.parent.postMessage({ source: PAGE_DRAW_MESSAGE, action, ...extra }, '*')
}

export function PageDrawOverlay() {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const pageKey = params.get('pageKey') ?? ''
  const title = params.get('title') ?? ''
  const [drawing, setDrawing] = useState<DrawDrawing | null | undefined>(undefined)
  const [seeThrough, setSeeThrough] = usePageDrawSeeThrough()

  useEffect(() => {
    let cancelled = false
    void getOrCreatePageDrawing(pageKey, title).then((next) => {
      if (!cancelled) setDrawing(next)
    })
    return () => {
      cancelled = true
    }
  }, [pageKey, title])

  useEffect(() => {
    document.documentElement.classList.toggle('one-panel-page-draw-see-through', seeThrough)
    postToPage('seeThrough', { on: seeThrough })
    return () => {
      document.documentElement.classList.remove('one-panel-page-draw-see-through')
    }
  }, [seeThrough])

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
    <div className={cn('one-panel-draw-overlay', seeThrough && 'one-panel-draw-overlay--see-through')}>
      <DrawCanvas
        key={drawing.id}
        drawingId={drawing.id}
        overlay
        seeThrough={seeThrough}
        onClickPage={() => postToPage('clickThrough', { on: true })}
        onCloseOverlay={() => postToPage('close')}
        onOpenTab={() => void openDrawPage(drawing.id)}
        onToggleSeeThrough={() => void setSeeThrough(!seeThrough)}
      />
    </div>
  )
}
