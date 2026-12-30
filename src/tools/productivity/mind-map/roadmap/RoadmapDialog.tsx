import { useTranslation } from 'react-i18next'

import type { RoadmapError } from '@/core/roadmap/parse'
import { ROADMAP_VIEWS, type RoadmapDocument, type RoadmapView } from '@/core/roadmap/types'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { cn } from '@/shared/utils/cn'
import { RoadmapBody } from './RoadmapViews'

export interface RoadmapDialogState {
  roadmap: RoadmapDocument | null
  view: RoadmapView
  errors: RoadmapError[] | null
}

/** Shows a roadmap in one of its four views, or the errors from a file that did not load. */
export function RoadmapDialog({
  state,
  onViewChange,
  onOpenChange,
  onOpenFile,
}: {
  state: RoadmapDialogState | null
  onViewChange: (view: RoadmapView) => void
  onOpenChange: (open: boolean) => void
  onOpenFile: () => void
}) {
  const { t } = useTranslation()
  const roadmap = state?.roadmap ?? null

  return (
    <Dialog open={state !== null} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 overflow-hidden sm:max-w-[min(96vw,1200px)]">
        <DialogHeader>
          <DialogTitle>{roadmap?.title ?? t('roadmap.dialog.title')}</DialogTitle>
          <DialogDescription>
            {roadmap?.description ?? t('roadmap.dialog.description')}
          </DialogDescription>
        </DialogHeader>

        {state?.errors ? (
          <div
            role="alert"
            className="max-h-48 overflow-auto rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          >
            <p className="font-medium">{t('roadmap.dialog.loadError')}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {state.errors.map((error, index) => (
                <li key={`${error.path}-${index}`}>
                  {error.path ? <code className="mr-1">{error.path}</code> : null}
                  {error.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {roadmap ? (
          <>
            <div role="group" aria-label={t('roadmap.view.label')} className="flex flex-wrap gap-1">
              {ROADMAP_VIEWS.map((view) => (
                <Button
                  key={view}
                  type="button"
                  size="sm"
                  variant={view === state?.view ? 'default' : 'outline'}
                  aria-pressed={view === state?.view}
                  className={cn('h-8', view === state?.view && 'pointer-events-none')}
                  onClick={() => onViewChange(view)}
                >
                  {t(`roadmap.view.${view}`)}
                </Button>
              ))}
            </div>
            <div className="mindmap-scroll min-h-0 flex-1 overflow-auto rounded-md border bg-muted/20 p-3">
              <RoadmapBody doc={roadmap} view={state?.view ?? 'timeline'} />
            </div>
          </>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onOpenFile}>
            {t('roadmap.dialog.openFile')}
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {t('roadmap.dialog.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
