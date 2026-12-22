import { RefreshCwIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { techScanFilename, techScanToCsv, techScanToJson } from '@/core/engines/techStack/export'
import { SiteAccessBar } from '@/features/site-access/SiteAccessBar'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import { scanAccent } from '../categoryStyle'
import { downloadCsv, downloadJson } from '../download'
import '../i18n'
import { useTechScan } from '../useTechScan'
import { ScanBody } from './ScanBody'
import { ScanFooter } from './ScanFooter'
import { TechScanHero } from './TechScanHero'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

interface TechStackViewProps {
  /** The popover scrolls on its own; the tool page lets its container scroll. */
  scrollable?: boolean
  /** Tool pages already render the access prompt above their content. */
  showAccessPrompt?: boolean
  onNavigate?: () => void
}

export function TechStackView({
  scrollable = false,
  showAccessPrompt = false,
  onNavigate,
}: TechStackViewProps) {
  const { t } = useTranslation()
  const { state, rescan, checkHeaders, headersBusy, deepScan, deepScanBusy } = useTechScan()
  const reduce = useReducedMotion()
  const scan = state.scan
  const isLoading = state.status === 'loading'
  const canExport = state.status === 'ready' && Boolean(scan) && scan!.hits.length > 0
  const accent = scanAccent(state.status === 'error' ? 'error' : isLoading ? 'loading' : 'ready', scan?.hits.length ?? 0)

  const exportCsv = () => {
    if (scan) downloadCsv(techScanToCsv(scan), techScanFilename(scan, 'csv'))
  }
  const exportJson = () => {
    if (scan) downloadJson(techScanToJson(scan), techScanFilename(scan, 'json'))
  }

  return (
    <div className={cn('@container flex min-h-0 flex-1 flex-col', !scrollable && 'p-3')}>
      {showAccessPrompt && (
        <div className="relative z-10 shrink-0">
          <SiteAccessBar />
        </div>
      )}
      <motion.div
        className="flex min-h-0 flex-1 flex-col"
        initial={reduce ? false : 'hidden'}
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.035, delayChildren: 0.04 } } }}
      >
        <TechScanHero
          host={scan ? hostOf(scan.url) : ''}
          count={scan?.hits.length ?? null}
          loading={isLoading}
          accent={accent}
          inPopover={scrollable}
          pinned={!scrollable}
          actions={
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                size="xs"
                variant="outline"
                className="hidden h-8 px-2 text-[11px] @[28rem]:inline-flex"
                disabled={state.status !== 'ready' || headersBusy || isLoading}
                onClick={() => void checkHeaders()}
              >
                {headersBusy ? t('techStack.headers.checking') : t('techStack.headers.check')}
              </Button>
              <Button
                size="xs"
                variant="outline"
                className="hidden h-8 px-2 text-[11px] @[34rem]:inline-flex"
                disabled={state.status !== 'ready' || deepScanBusy || isLoading}
                onClick={() => void deepScan()}
              >
                {deepScanBusy ? t('techStack.deep.checking') : t('techStack.deep.check')}
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-8 shrink-0 text-foreground"
                aria-label={t('techStack.refresh')}
                title={t('techStack.refresh')}
                onClick={rescan}
              >
                <RefreshCwIcon className={cn('size-4', isLoading && 'animate-spin motion-reduce:animate-none')} />
              </Button>
            </div>
          }
        />
        <div
          className={cn(
            'relative min-h-0 px-3.5 pt-3 pb-1',
            scrollable && 'z-0 flex-1 overflow-y-auto overscroll-contain',
          )}
        >
          <ScanBody
            state={state}
            onRetry={rescan}
            headerNote={
              state.status === 'ready' && scan?.headerSource === 'none' ? (
                <p className="mb-2 text-[11px] text-muted-foreground">{t('techStack.headers.notChecked')}</p>
              ) : state.status === 'ready' && scan?.headerSource === 'fetch' ? (
                <p className="mb-2 text-[11px] text-muted-foreground">{t('techStack.headers.fromFetch')}</p>
              ) : null
            }
          />
        </div>
        <ScanFooter
          canExport={canExport}
          showOpen={Boolean(onNavigate)}
          inPopover={scrollable}
          onExportCsv={exportCsv}
          onExportJson={exportJson}
          onNavigate={onNavigate}
        />
      </motion.div>
    </div>
  )
}
