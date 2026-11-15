import type { QualityReport } from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

interface Props {
  open: boolean
  report: QualityReport | null
  onOpenChange: (open: boolean) => void
  onApply: (id: QualityReport['suggestions'][number]['id']) => void
}

export function QualityDialog({ open, report, onOpenChange, onApply }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm">Data quality audit</DialogTitle>
        </DialogHeader>
        {report && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-900 dark:bg-emerald-950/40">
              <div>
                <div className="text-sm font-bold text-emerald-800 dark:text-emerald-200">{report.score}% quality score</div>
                <div className="text-[10px] text-emerald-700">
                  {report.rowCount} rows · {report.emptyCells} empty cells · {report.duplicateRows} duplicates
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              {report.columns.slice(0, 8).map((col) => (
                <div key={col.key} className="flex items-center justify-between rounded-lg border bg-muted/30 px-2 py-1.5">
                  <span className="truncate">{col.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {col.emptyCount} empty · {Math.round(col.fillRate * 100)}% fill
                    {col.invalidUrls ? ` · ${col.invalidUrls} bad URLs` : ''}
                  </span>
                </div>
              ))}
            </div>
            {report.suggestions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Suggestions</p>
                {report.suggestions.map((s) => (
                  <Button
                    key={s.id}
                    type="button"
                    size="xs"
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => onApply(s.id)}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
