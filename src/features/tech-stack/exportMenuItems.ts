import { DownloadIcon } from 'lucide-react'

import { techScanFilename, techScanToCsv, techScanToJson } from '@/core/engines/techStack/export'
import type { TechScan } from '@/core/engines/techStack/types'
import type { ToolPageMenuItem } from '@/shared/components/ToolPage'

import { downloadCsv, downloadJson } from './download'
import type { TechScanState } from './useTechScan'

export function canExportTechScan(state: TechScanState): boolean {
  return state.status === 'ready' && state.scan !== null && state.scan.hits.length > 0
}

export function exportTechScanCsv(scan: TechScan): void {
  downloadCsv(techScanToCsv(scan), techScanFilename(scan, 'csv'))
}

export function exportTechScanJson(scan: TechScan): void {
  downloadJson(techScanToJson(scan), techScanFilename(scan, 'json'))
}

export function techExportMenuItems(
  state: TechScanState,
  labels: { csv: string; json: string },
): ToolPageMenuItem[] {
  const canExport = canExportTechScan(state)
  return [
    {
      id: 'tech-export-csv',
      label: labels.csv,
      icon: DownloadIcon,
      disabled: !canExport,
      onSelect: () => {
        if (state.scan) exportTechScanCsv(state.scan)
      },
    },
    {
      id: 'tech-export-json',
      label: labels.json,
      icon: DownloadIcon,
      disabled: !canExport,
      onSelect: () => {
        if (state.scan) exportTechScanJson(state.scan)
      },
    },
  ]
}
