import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getOrCreatePageDrawing, openDrawPage, type DrawDrawing } from '@/core/draw'
import { DrawCanvas } from '@/tools/design/draw/DrawCanvas'
import { PAGE_DRAW_HOST_MESSAGE, postToPageDrawHost } from '@/tools/design/draw/pageDrawHost'
import { usePageDrawSeeThrough } from '@/tools/design/draw/usePageDrawSeeThrough'
import { cn } from '@/shared/utils/cn'

export function PageDrawOverlay() {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const pageKey = params.get('pageKey') ?? ''
  const title = params.get('title') ?? ''
  const [drawing, setDrawing] = useState<DrawDrawing | null | undefined>(undefined)
  const [seeThrough, setSeeThrough] = usePageDrawSeeThrough()
  const [recording, setRecording] = useState(params.get('recording') === '1')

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
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; action?: string; on?: boolean } | null
      if (!data || data.source !== PAGE_DRAW_HOST_MESSAGE) return
      if (data.action === 'recording') setRecording(data.on === true)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const effectiveSeeThrough = recording || seeThrough

  useEffect(() => {
    document.documentElement.classList.toggle('one-panel-page-draw-see-through', effectiveSeeThrough)
    postToPageDrawHost('seeThrough', { on: effectiveSeeThrough })
    document.documentElement.classList.toggle('one-panel-page-draw-recording', recording)
    return () => {
      document.documentElement.classList.remove('one-panel-page-draw-see-through')
      document.documentElement.classList.remove('one-panel-page-draw-recording')
    }
  }, [effectiveSeeThrough, recording])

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
    <div
      className={cn(
        'one-panel-draw-overlay',
        effectiveSeeThrough && 'one-panel-draw-overlay--see-through',
        recording && 'one-panel-draw-overlay--recording',
      )}
    >
      <DrawCanvas
        key={drawing.id}
        drawingId={drawing.id}
        overlay
        recording={recording}
        seeThrough={effectiveSeeThrough}
        onClickPage={() => postToPageDrawHost('clickThrough', { on: true })}
        onCloseOverlay={() => postToPageDrawHost('close')}
        onOpenTab={() => void openDrawPage(drawing.id)}
        onToggleSeeThrough={recording ? undefined : () => void setSeeThrough(!seeThrough)}
      />
    </div>
  )
}
