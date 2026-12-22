import type React from 'react'
import { RefreshCwIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'

import type { TechScanState } from '../useTechScan'
import { MoreInfoTab } from './MoreInfoTab'
import { ScanSection } from './ScanSection'
import { TechnologiesTab } from './TechnologiesTab'

const SKELETON_ROWS = 5
const SCROLL_CONTENT_CLASS = 'mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain'

function LoadingRows() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-busy="true" aria-label={t('techStack.scanning')} className="flex flex-col gap-2">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2">
          <Skeleton className="size-8 shrink-0 rounded-xl" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  )
}

export function ScanBody({
  state,
  onRetry,
  headerNote,
}: {
  state: TechScanState
  onRetry: () => void
  headerNote?: React.ReactNode
}) {
  const { t } = useTranslation()
  if (state.scan) {
    return (
      <ScanSection className="flex min-h-0 flex-1 flex-col">
        {headerNote}
        <Tabs defaultValue="technologies" className="flex min-h-0 flex-1 flex-col">
          <TabsList variant="attached" fullWidth>
            <TabsTrigger value="technologies" count={state.scan.hits.length}>
              {t('techStack.tab.technologies')}
            </TabsTrigger>
            <TabsTrigger value="more">{t('techStack.tab.moreInfo')}</TabsTrigger>
          </TabsList>
          <TabsContent value="technologies" className={SCROLL_CONTENT_CLASS}>
            {state.scan.hits.length === 0 ? (
              <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                {t('web.techStack.empty')}
              </p>
            ) : (
              <TechnologiesTab hits={state.scan.hits} />
            )}
          </TabsContent>
          <TabsContent value="more" className={SCROLL_CONTENT_CLASS}>
            <MoreInfoTab scan={state.scan} />
          </TabsContent>
        </Tabs>
      </ScanSection>
    )
  }
  if (state.status === 'error') {
    return (
      <ScanSection className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
        <p>{t(state.errorKey)}</p>
        <Button size="xs" variant="outline" onClick={onRetry}>
          <RefreshCwIcon /> {t('common.tryAgain')}
        </Button>
      </ScanSection>
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <LoadingRows />
    </div>
  )
}
