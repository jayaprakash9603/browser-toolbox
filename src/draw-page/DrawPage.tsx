import { ArrowLeftIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  addLibraryItems,
  drawPageUrl,
  fetchLibraryItems,
  getDrawing,
  getLastDrawingId,
  putDrawing,
  takeAddLibraryUrlFromLocation,
  toolboxDrawUrl,
  type DrawDrawing,
} from '@/core/draw'
import { Button } from '@/shared/components/ui/button'
import { DrawCanvas } from '@/tools/design/draw/DrawCanvas'
import { usePendingDrawLibrary } from '@/tools/design/draw/usePendingLibrary'

export function DrawPage({ drawingId }: { drawingId: string | null }) {
  const { t } = useTranslation()
  const [drawing, setDrawing] = useState<DrawDrawing | null | undefined>(undefined)
  usePendingDrawLibrary()

  useEffect(() => {
    const libraryUrl = takeAddLibraryUrlFromLocation(window.location, (next) => {
      window.history.replaceState({}, document.title, next)
    })
    if (!libraryUrl) return
    let cancelled = false
    void (async () => {
      try {
        await addLibraryItems(await fetchLibraryItems(libraryUrl))
      } catch {
        // The libraries.excalidraw.com content script is the primary installer.
      }
      if (cancelled || drawingId) return
      const lastId = await getLastDrawingId()
      window.location.replace(lastId ? drawPageUrl(lastId) : toolboxDrawUrl())
    })()
    return () => {
      cancelled = true
    }
  }, [drawingId])

  useEffect(() => {
    if (!drawingId) return
    let cancelled = false
    void getDrawing(drawingId).then((next) => {
      if (!cancelled) setDrawing(next ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [drawingId])

  const backHref = toolboxDrawUrl(drawingId)

  if (!drawingId || drawing === null) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="flex max-w-sm flex-col items-center gap-3">
          <p className="text-sm text-muted-foreground">{t('draw.notFound')}</p>
          <Button asChild>
            <a href={toolboxDrawUrl()}>{t('draw.backToDraw')}</a>
          </Button>
        </div>
      </div>
    )
  }

  if (!drawing) {
    return (
      <div className="grid h-full place-items-center text-xs text-muted-foreground">{t('nav.loading')}</div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <Button asChild variant="ghost" size="icon-sm" aria-label={t('draw.backToDraw')}>
          <a href={backHref}>
            <ArrowLeftIcon />
          </a>
        </Button>
        <input
          value={drawing.name}
          aria-label={t('draw.rename')}
          className="h-8 min-w-0 flex-1 rounded-md border-0 bg-transparent px-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => setDrawing({ ...drawing, name: event.target.value })}
          onBlur={(event) => {
            const name = event.target.value.trim() || t('draw.untitled')
            const next = { ...drawing, name, updatedAt: Date.now() }
            setDrawing(next)
            void putDrawing(next)
          }}
        />
      </header>
      <div className="min-h-0 flex-1">
        <DrawCanvas
          key={drawing.id}
          drawingId={drawing.id}
          readOnly={drawing.trashedAt != null}
          onOpenDrawings={() => {
            window.location.href = toolboxDrawUrl()
          }}
        />
      </div>
    </div>
  )
}
