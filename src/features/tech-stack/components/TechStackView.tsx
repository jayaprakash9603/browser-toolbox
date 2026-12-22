import { RefreshCwIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { SiteAccessBar } from '@/features/site-access/SiteAccessBar'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import { scanAccent } from '../categoryStyle'
import { canExportTechScan, exportTechScanCsv, exportTechScanJson } from '../exportMenuItems'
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

export type TechStackController = ReturnType<typeof useTechScan>

interface TechStackPanelProps {
  tech: TechStackController
  /** The popover scrolls on its own and keeps its export footer; the tool page exports from its header menu. */
  scrollable?: boolean
  /** Tool pages already render the access prompt above their content. */
  showAccessPrompt?: boolean
  onNavigate?: () => void
}

export function TechStackPanel({
  tech,
  scrollable = false,
  showAccessPrompt = false,
  onNavigate,
}: TechStackPanelProps) {
  const { t } = useTranslation()
  const { state, rescan, checkHeaders, headersBusy, deepScan, deepScanBusy } = tech
  const reduce = useReducedMotion()
  const scan = state.scan
  const isLoading = state.status === 'loading'
  const canExport = canExportTechScan(state)
  const accent = scanAccent(state.status === 'error' ? 'error' : isLoading ? 'loading' : 'ready', scan?.hits.length ?? 0)

  const exportCsv = () => {
    if (scan) exportTechScanCsv(scan)
  }
  const exportJson = () => {
    if (scan) exportTechScanJson(scan)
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
        <div className="flex min-h-0 flex-1 flex-col px-3.5 pt-3 pb-1">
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
        {scrollable && (
          <ScanFooter
            canExport={canExport}
            showOpen={Boolean(onNavigate)}
            onExportCsv={exportCsv}
            onExportJson={exportJson}
            onNavigate={onNavigate}
          />
        )}
      </motion.div>
    </div>
  )
}

export function TechStackView({
  scrollable = false,
  showAccessPrompt = false,
  onNavigate,
}: Omit<TechStackPanelProps, 'tech'>) {
  const tech = useTechScan()
  return (
    <TechStackPanel
      tech={tech}
      scrollable={scrollable}
      showAccessPrompt={showAccessPrompt}
      onNavigate={onNavigate}
    />
  )
}
