import type { ScrapeHistoryEntry } from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'

interface Props {
  entries: ScrapeHistoryEntry[]
  onClear: () => void
  onView: (entry: ScrapeHistoryEntry) => void
  onReexport: (entry: ScrapeHistoryEntry) => void
  onRerun: (entry: ScrapeHistoryEntry) => void
  onSaveTemplate: (entry: ScrapeHistoryEntry) => void
  onDelete: (id: string) => void
}

export function HistoryView({ entries, onClear, onView, onReexport, onRerun, onSaveTemplate, onDelete }: Props) {
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold">Extraction history</h2>
          <p className="text-[10px] text-muted-foreground">Saved runs cached in local browser storage</p>
        </div>
        <Button type="button" variant="ghost" size="xs" className="text-destructive" onClick={onClear} disabled={!entries.length}>
          Clear history
        </Button>
      </div>
      {entries.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
          No history yet. Completed crawls appear here.
        </p>
      )}
      <div className="space-y-2">
        {entries.map((entry) => (
          <div key={entry.id} className="space-y-1.5 rounded-xl border bg-card p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                <span className={`size-2 shrink-0 rounded-full ${entry.status === 'success' ? 'bg-emerald-500' : entry.status === 'error' ? 'bg-destructive' : 'bg-amber-500'}`} />
                <span className="truncate">{entry.url.replace(/^https?:\/\//, '')}</span>
              </div>
              <span className="shrink-0 text-[10px] text-muted-foreground">{new Date(entry.timestamp).toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-muted/50 p-2 text-[11px] text-muted-foreground">
              <span>
                <strong className="text-foreground">{entry.rowCount}</strong> rows
              </span>
              <span>
                <strong className="text-foreground">{entry.pages}</strong> pages
              </span>
              <span className="capitalize">{entry.status}</span>
            </div>
            {entry.error && <p className="text-[10px] text-destructive">{entry.error}</p>}
            <div className="flex justify-end gap-1 pt-1">
              <Button type="button" size="xs" variant="outline" onClick={() => onSaveTemplate(entry)}>
                Save template
              </Button>
              <Button type="button" size="xs" variant="outline" disabled={!entry.rows?.length} onClick={() => onReexport(entry)}>
                Re-export
              </Button>
              <Button type="button" size="xs" variant="outline" onClick={() => onRerun(entry)}>
                Re-run
              </Button>
              <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => onDelete(entry.id)}>
                Delete
              </Button>
              <Button type="button" size="xs" className="bg-orange-50 text-orange-700 hover:bg-orange-100" onClick={() => onView(entry)}>
                View data
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
