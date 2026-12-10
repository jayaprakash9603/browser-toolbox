import {
  CrosshairIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  RefreshCwIcon,
  RepeatIcon,
  ZapIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'

interface Props {
  candidateCount: number
  canPickColumn: boolean
  gridVisible: boolean
  disabled?: boolean
  onDetect: () => void
  onTryAnother: () => void
  onToggleGrid: () => void
  onPickRows: () => void
  onAddColumn: () => void
  onRefresh: () => void
}

export function ExtractorToolbar({
  candidateCount,
  canPickColumn,
  gridVisible,
  disabled,
  onDetect,
  onTryAnother,
  onToggleGrid,
  onPickRows,
  onAddColumn,
  onRefresh,
}: Props) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
      <Button
        type="button"
        size="xs"
        disabled={disabled}
        className="shrink-0 bg-orange-600 text-white hover:bg-orange-700"
        onClick={onDetect}
      >
        <ZapIcon className="size-3.5" />
        {t('dataScraper.autoDetect')}
        {candidateCount > 0 && (
          <span className="rounded bg-orange-800/60 px-1.5 font-mono text-[10px]">{candidateCount} found</span>
        )}
      </Button>
      <Button type="button" size="xs" variant="secondary" disabled={disabled || candidateCount < 2} className="shrink-0" onClick={onTryAnother}>
        <RepeatIcon className="size-3.5" />
        {t('dataScraper.tryAnother')}
      </Button>
      <Button
        type="button"
        size="xs"
        variant={gridVisible ? 'secondary' : 'outline'}
        disabled={disabled || !canPickColumn}
        className="shrink-0"
        aria-pressed={gridVisible}
        onClick={onToggleGrid}
        title={gridVisible ? t('dataScraper.hideGrid') : t('dataScraper.showGrid')}
      >
        {gridVisible ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
        {gridVisible ? t('dataScraper.hideGrid') : t('dataScraper.showGrid')}
      </Button>
      <Button type="button" size="xs" variant="outline" disabled={disabled} className="shrink-0" onClick={onPickRows}>
        <CrosshairIcon className="size-3.5 text-orange-600" />
        {t('dataScraper.pickRows')}
      </Button>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled || !canPickColumn}
        className="shrink-0"
        onClick={onAddColumn}
      >
        <PlusIcon className="size-3.5" />
        {t('dataScraper.addColumn')}
      </Button>
      <Button type="button" size="icon-xs" variant="outline" disabled={disabled} className="shrink-0" onClick={onRefresh} title={t('dataScraper.refresh')}>
        <RefreshCwIcon />
      </Button>
    </div>
  )
}
