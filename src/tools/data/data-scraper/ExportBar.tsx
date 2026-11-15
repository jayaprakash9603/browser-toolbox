import { useState } from 'react'

import {
  exportScrapeCsv,
  exportScrapeJson,
  exportScrapeTsv,
  exportScrapeXlsx,
  type ScrapeColumn,
  type ScrapeExportOptions,
  type ScrapeRow,
} from '@/core/scraper'
import { downloadBlob } from '@/features/netmon/download'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

interface Props {
  rows: ScrapeRow[]
  columns: ScrapeColumn[]
  hostLabel: string
  options?: ScrapeExportOptions
  onCopied?: (message: string) => void
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10)
}

export function ExportBar({ rows, columns, hostLabel, options, onCopied }: Props) {
  const [filename, setFilename] = useState('')
  const [includeHeaders, setIncludeHeaders] = useState(options?.includeHeaders !== false)
  const [includeHidden, setIncludeHidden] = useState(Boolean(options?.includeHidden))
  const suggested = `${hostLabel || 'scrape'}-${stamp()}`
  const base = filename.trim() || suggested
  const disabled = rows.length === 0
  const count = rows.length
  const exportOptions: ScrapeExportOptions = { ...options, includeHeaders, includeHidden }

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Input
        value={filename || suggested}
        onChange={(e) => setFilename(e.target.value)}
        className="h-7 w-[9.5rem] font-mono text-[10px]"
        title="Export filename"
        aria-label="Export filename"
      />
      <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <input type="checkbox" checked={includeHeaders} onChange={(e) => setIncludeHeaders(e.target.checked)} />
        Headers
      </label>
      <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <input type="checkbox" checked={includeHidden} onChange={(e) => setIncludeHidden(e.target.checked)} />
        Hidden
      </label>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled}
        title={`Export ${count} records as CSV`}
        onClick={() =>
          downloadBlob(new Blob([exportScrapeCsv(rows, columns, exportOptions)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`)
        }
      >
        CSV
      </Button>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled}
        title={`Export ${count} records as Excel`}
        onClick={() => {
          const bytes = exportScrapeXlsx(rows, columns, exportOptions)
          downloadBlob(
            new Blob([new Uint8Array(bytes)], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            }),
            `${base}.xlsx`,
          )
        }}
      >
        XLSX
      </Button>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled}
        title={`Copy ${count} records as TSV`}
        onClick={() => {
          void navigator.clipboard.writeText(exportScrapeTsv(rows, columns, exportOptions)).then(() => {
            onCopied?.(`Copied ${count} records as TSV`)
          })
        }}
      >
        TSV
      </Button>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled}
        title={`Export ${count} records as JSON`}
        onClick={() =>
          downloadBlob(
            new Blob([exportScrapeJson(rows, columns, 2, exportOptions)], { type: 'application/json' }),
            `${base}.json`,
          )
        }
      >
        JSON
      </Button>
    </div>
  )
}
