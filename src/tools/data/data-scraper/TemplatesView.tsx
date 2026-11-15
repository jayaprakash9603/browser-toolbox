import { PlusIcon } from 'lucide-react'

import type { ScrapeTemplate } from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

interface Props {
  templates: ScrapeTemplate[]
  activeDomain: string
  onNew: () => void
  onRun: (template: ScrapeTemplate) => void
  onEdit: (template: ScrapeTemplate) => void
  onRename: (template: ScrapeTemplate) => void
  onDelete: (id: string) => void
  onDuplicate: (id: string) => void
  onExport: () => void
  onImport: (file: File) => void
}

export function TemplatesView({
  templates,
  activeDomain,
  onNew,
  onRun,
  onEdit,
  onRename,
  onDelete,
  onDuplicate,
  onExport,
  onImport,
}: Props) {
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold">Saved scraping templates</h2>
          <p className="text-[10px] text-muted-foreground">Reusable selectors for recurring websites</p>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" size="xs" variant="outline" onClick={onExport} disabled={!templates.length}>
            Export
          </Button>
          <label className="inline-flex h-7 cursor-pointer items-center rounded-md border px-2 text-xs">
            Import
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onImport(file)
                e.target.value = ''
              }}
            />
          </label>
          <Button type="button" size="xs" className="bg-orange-600 hover:bg-orange-700" onClick={onNew}>
            <PlusIcon className="size-3" />
            New
          </Button>
        </div>
      </div>
      {templates.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
          No templates yet. Extract a page, then save it as a template.
        </p>
      )}
      <div className="space-y-2">
        {templates.map((tpl) => {
          const active = activeDomain && tpl.domain && activeDomain.includes(tpl.domain.replace(/^www\./, ''))
          return (
            <div
              key={tpl.id}
              className={cn(
                'space-y-2 rounded-xl border p-3',
                active ? 'border-orange-200 bg-orange-50/40 dark:border-orange-900 dark:bg-orange-950/20' : 'bg-card',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold">{tpl.name}</h3>
                  <p className="font-mono text-[10px] text-muted-foreground">{tpl.urlPattern || tpl.domain}</p>
                </div>
                {active && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-semibold text-emerald-800">
                    Active site
                  </span>
                )}
              </div>
              <div className="space-y-1 rounded-lg border bg-background/80 p-2 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Columns</span>
                  <span className="truncate font-mono">{tpl.columns.map((c) => c.label).join(', ') || '—'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Pagination</span>
                  <span>
                    {tpl.pagination.mode} · max {tpl.pagination.maxPages}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-muted-foreground">
                  {tpl.lastUsedAt ? `Last used ${new Date(tpl.lastUsedAt).toLocaleString()}` : 'Never used'}
                </span>
                <div className="flex gap-1">
                  <Button type="button" size="xs" variant="outline" onClick={() => onRename(tpl)}>
                    Rename
                  </Button>
                  <Button type="button" size="xs" variant="outline" onClick={() => onDuplicate(tpl.id)}>
                    Duplicate
                  </Button>
                  <Button type="button" size="xs" variant="outline" onClick={() => onEdit(tpl)}>
                    Edit
                  </Button>
                  <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => onDelete(tpl.id)}>
                    Delete
                  </Button>
                  <Button type="button" size="xs" className="bg-orange-600 hover:bg-orange-700" onClick={() => onRun(tpl)}>
                    Run template
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
