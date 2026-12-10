import { useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { BookmarkIcon, CopyIcon, ShieldIcon, Trash2Icon } from 'lucide-react'

import {
  filterRows,
  type ScrapeColumn,
  type ScrapeColumnFilter,
  type ScrapeFilterOp,
  type ScrapeRow,
  type ScraperViewMode,
} from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
import { Input } from '@/shared/components/ui/input'
import { cn } from '@/shared/utils/cn'

import { ExportBar } from './ExportBar'

interface Props {
  rows: ScrapeRow[]
  columns: ScrapeColumn[]
  hostLabel: string
  viewMode: ScraperViewMode
  qualityScore?: number
  onViewMode: (mode: ScraperViewMode) => void
  onColumnsChange: (columns: ScrapeColumn[]) => void
  onClear: () => void
  onQuality: () => void
  onSaveTemplate: () => void
}

function isImageCol(col: ScrapeColumn) {
  return col.attr === 'src' || col.dataType === 'image'
}

function isLinkCol(col: ScrapeColumn) {
  return col.attr === 'href' || col.dataType === 'url'
}

export function ResultsWorkspace({
  rows,
  columns,
  hostLabel,
  viewMode,
  qualityScore,
  onViewMode,
  onColumnsChange,
  onClear,
  onQuality,
  onSaveTemplate,
}: Props) {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<string | undefined>()
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [columnFilters, setColumnFilters] = useState<ScrapeColumnFilter[]>([])
  const [filterCol, setFilterCol] = useState('')
  const [filterOp, setFilterOp] = useState<ScrapeFilterOp>('contains')
  const [filterValue, setFilterValue] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [detail, setDetail] = useState<ScrapeRow | null>(null)
  const parentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 160)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const visibleCols = useMemo(
    () => columns.filter((c) => !c.hidden).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [columns],
  )

  const filtered = useMemo(
    () => filterRows(rows, { search, columnFilters, sortKey, sortDir }, columns),
    [rows, search, columnFilters, sortKey, sortDir, columns],
  )

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual, same as HistoryVirtualList
  const virtualizer = useVirtualizer({
    count: filtered.rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (viewMode === 'compact' ? 28 : viewMode === 'card' ? 88 : 44),
    overscan: 12,
  })

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const toggleAll = (on: boolean) => {
    setSelected(on ? new Set(filtered.indices) : new Set())
  }

  const toggleRow = (sourceIndex: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(sourceIndex)) next.delete(sourceIndex)
      else next.add(sourceIndex)
      return next
    })
  }

  const exportRows = selected.size
    ? filtered.indices.filter((i) => selected.has(i)).map((i) => rows[i])
    : filtered.rows

  const copyRow = (row: ScrapeRow) => {
    const line = visibleCols.map((c) => row[c.key] ?? '').join('\t')
    void navigator.clipboard.writeText(line)
  }

  const compact = viewMode === 'compact'
  const useVirtual = filtered.rows.length > 80
  const items = useVirtual ? virtualizer.getVirtualItems() : filtered.rows.map((_, i) => ({ index: i, start: 0, size: 0, key: i }))

  return (
    <section className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex flex-col gap-2 border-b bg-muted/30 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              Extracted records
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px]">{filtered.rows.length}</span>
              {filtered.rows.length !== rows.length && (
                <span className="text-[10px] font-normal text-muted-foreground">of {rows.length}</span>
              )}
              {selected.size > 0 && (
                <span className="text-[10px] font-normal text-muted-foreground">{selected.size} selected</span>
              )}
            </span>
            <div className="flex rounded-md bg-muted p-0.5 text-[10px]">
              {(['table', 'compact', 'card'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onViewMode(mode)}
                  className={cn(
                    'rounded px-2 py-0.5 capitalize',
                    viewMode === mode ? 'bg-background font-semibold shadow-xs' : 'text-muted-foreground',
                  )}
                >
                  {mode === 'card' ? 'Cards' : mode}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {selected.size > 0 && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  const tsv = exportRows
                    .map((row) => visibleCols.map((c) => (row[c.key] ?? '').replace(/\t/g, ' ')).join('\t'))
                    .join('\n')
                  void navigator.clipboard.writeText(tsv)
                }}
              >
                Copy selected
              </Button>
            )}
            <ExportBar
              rows={exportRows}
              columns={columns}
              hostLabel={hostLabel}
              onCopied={(message) => {
                setCopied(message)
                window.setTimeout(() => setCopied(null), 2200)
              }}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Filter rows or search text…"
            className="h-7 flex-1 text-xs"
          />
          <Button type="button" size="xs" variant="outline" className="shrink-0 text-amber-800" onClick={onQuality}>
            <ShieldIcon className="size-3 text-amber-600" />
            Quality{qualityScore != null ? ` (${qualityScore}%)` : ''}
          </Button>
          <Button type="button" size="icon-xs" variant="ghost" onClick={onClear} title="Clear table">
            <Trash2Icon />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <select
            className="h-7 rounded-md border bg-background px-1.5 text-[10px]"
            value={filterCol}
            onChange={(e) => setFilterCol(e.target.value)}
          >
            <option value="">Column…</option>
            {visibleCols.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="h-7 rounded-md border bg-background px-1.5 text-[10px]"
            value={filterOp}
            onChange={(e) => setFilterOp(e.target.value as ScrapeFilterOp)}
          >
            <option value="contains">contains</option>
            <option value="exact">exact</option>
            <option value="starts">starts with</option>
            <option value="ends">ends with</option>
            <option value="empty">empty</option>
            <option value="notEmpty">not empty</option>
            <option value="gt">&gt;</option>
            <option value="lt">&lt;</option>
            <option value="gte">≥</option>
            <option value="lte">≤</option>
          </select>
          {filterOp !== 'empty' && filterOp !== 'notEmpty' && (
            <Input value={filterValue} onChange={(e) => setFilterValue(e.target.value)} className="h-7 w-28 text-[10px]" placeholder="Value" />
          )}
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={!filterCol}
            onClick={() => {
              setColumnFilters((prev) => [...prev, { columnKey: filterCol, op: filterOp, value: filterValue }])
              setFilterValue('')
            }}
          >
            Add filter
          </Button>
          {columnFilters.length > 0 && (
            <Button type="button" size="xs" variant="ghost" onClick={() => setColumnFilters([])}>
              Clear filters
            </Button>
          )}
        </div>
        {copied && <span className="text-[10px] text-emerald-700">{copied}</span>}
        {columnFilters.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {columnFilters.map((f, i) => (
              <button
                key={`${f.columnKey}-${i}`}
                type="button"
                className="rounded-full border px-2 py-0.5 text-[10px]"
                onClick={() => setColumnFilters((prev) => prev.filter((_, idx) => idx !== i))}
              >
                {visibleCols.find((c) => c.key === f.columnKey)?.label ?? f.columnKey} {f.op} {f.value ?? ''} ×
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === 'card' ? (
        <div ref={parentRef} className="min-h-0 flex-1 overflow-auto p-2">
          {filtered.rows.length === 0 ? (
            <Empty />
          ) : (
            <div
              className="relative grid gap-2"
              style={useVirtual ? { height: virtualizer.getTotalSize() } : undefined}
            >
              {items.map((item) => {
                const row = filtered.rows[item.index]
                const sourceIndex = filtered.indices[item.index]
                const imageCol = visibleCols.find(isImageCol)
                const titleCol = visibleCols.find((c) => c.attr === 'text') ?? visibleCols[0]
                const linkCol = visibleCols.find(isLinkCol)
                return (
                  <button
                    key={sourceIndex}
                    type="button"
                    onClick={() => setDetail(row)}
                    className="flex gap-2 rounded-lg border bg-background p-2 text-left hover:bg-orange-50/40"
                    style={
                      useVirtual
                        ? { position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${item.start}px)` }
                        : undefined
                    }
                  >
                    {imageCol && row[imageCol.key] && (
                      <img src={row[imageCol.key]} alt="" className="size-12 rounded border object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{titleCol ? row[titleCol.key] : `Row ${item.index + 1}`}</p>
                      {linkCol && row[linkCol.key] && (
                        <a
                          href={row[linkCol.key]}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate text-[10px] text-orange-600 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {row[linkCol.key]}
                        </a>
                      )}
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground">
                        {visibleCols
                          .slice(0, 4)
                          .map((c) => row[c.key])
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div ref={parentRef} className="min-h-0 flex-1 overflow-auto">
          <table className={cn('w-full border-collapse text-left text-[11px]', compact && 'text-[10px]')}>
            <thead className="sticky top-0 z-10 border-b bg-muted/95 font-semibold backdrop-blur-sm">
              <tr>
                <th className="w-7 p-2 text-center font-mono text-muted-foreground">#</th>
                <th className="w-8 p-2 text-center">
                  <Checkbox
                    checked={filtered.indices.length > 0 && filtered.indices.every((i) => selected.has(i))}
                    onCheckedChange={(v) => toggleAll(v === true)}
                  />
                </th>
                {visibleCols.map((col) => (
                  <th key={col.key} className="min-w-[72px] resize-x overflow-auto p-2">
                    <button type="button" className="flex items-center gap-1 hover:text-orange-600" onClick={() => toggleSort(col.key)}>
                      {col.label}
                      {sortKey === col.key && <span className="text-[9px]">{sortDir === 'asc' ? 'A-Z' : 'Z-A'}</span>}
                    </button>
                    <button
                      type="button"
                      className="ml-1 text-[9px] text-muted-foreground"
                      onClick={() => onColumnsChange(columns.map((c) => (c.key === col.key ? { ...c, hidden: true } : c)))}
                    >
                      hide
                    </button>
                  </th>
                ))}
                <th className="w-10 p-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.rows.length === 0 && (
                <tr>
                  <td colSpan={visibleCols.length + 3}>
                    <Empty />
                  </td>
                </tr>
              )}
              {useVirtual ? (
                <tr>
                  <td colSpan={visibleCols.length + 3} className="p-0">
                    <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                      {items.map((item) => {
                        const row = filtered.rows[item.index]
                        const sourceIndex = filtered.indices[item.index]
                        return (
                          <div
                            key={item.key}
                            className="absolute right-0 left-0 border-b hover:bg-orange-50/40"
                            style={{ transform: `translateY(${item.start}px)` }}
                          >
                            <RowCells
                              index={item.index}
                              sourceIndex={sourceIndex}
                              row={row}
                              columns={visibleCols}
                              compact={compact}
                              selected={selected.has(sourceIndex)}
                              onToggle={() => toggleRow(sourceIndex)}
                              onCopy={() => copyRow(row)}
                              onOpen={() => setDetail(row)}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.rows.map((row, i) => {
                  const sourceIndex = filtered.indices[i]
                  return (
                    <tr key={sourceIndex} className="border-b hover:bg-orange-50/40">
                      <RowCells
                        asCells
                        index={i}
                        sourceIndex={sourceIndex}
                        row={row}
                        columns={visibleCols}
                        compact={compact}
                        selected={selected.has(sourceIndex)}
                        onToggle={() => toggleRow(sourceIndex)}
                        onCopy={() => copyRow(row)}
                        onOpen={() => setDetail(row)}
                      />
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
        <span className="min-w-0 flex flex-1 flex-wrap items-center gap-2">
          <span>
            {rows.length} extracted · {filtered.rows.length} visible
            {selected.size ? ` · ${selected.size} selected` : ''}
          </span>
          {columns.some((c) => c.hidden) && (
            <span className="flex flex-wrap gap-1">
              {columns
                .filter((c) => c.hidden)
                .map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className="underline"
                    onClick={() => onColumnsChange(columns.map((col) => (col.key === c.key ? { ...col, hidden: false } : col)))}
                  >
                    Show {c.label}
                  </button>
                ))}
            </span>
          )}
        </span>
        <Button type="button" variant="ghost" size="xs" className="shrink-0 text-orange-600" onClick={onSaveTemplate}>
          <BookmarkIcon className="size-3" />
          Save as template
        </Button>
      </div>

      {detail && (
        <div className="absolute inset-x-3 bottom-12 z-20 max-h-64 overflow-auto rounded-xl border bg-background p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold">Record detail</p>
            <Button type="button" size="xs" variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
          </div>
          <dl className="grid gap-1.5 text-[11px]">
            {visibleCols.map((col) => (
              <div key={col.key}>
                <dt className="text-muted-foreground">{col.label}</dt>
                <dd className="break-all">{detail[col.key] || <span className="text-muted-foreground">empty</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )
}

function Empty() {
  return (
    <div className="p-8 text-center text-muted-foreground">
      <div className="text-sm font-medium text-foreground">No records extracted yet</div>
      <div className="mt-1 text-[10px]">Click Auto-detect grid or Pick rows to start</div>
    </div>
  )
}

function RowCells({
  asCells,
  index,
  row,
  columns,
  compact,
  selected,
  onToggle,
  onCopy,
  onOpen,
}: {
  asCells?: boolean
  index: number
  sourceIndex: number
  row: ScrapeRow
  columns: ScrapeColumn[]
  compact: boolean
  selected: boolean
  onToggle: () => void
  onCopy: () => void
  onOpen: () => void
}) {
  const pad = compact ? 'px-2 py-0.5' : 'p-2'
  const cells = (
    <>
      <td className={cn(pad, 'text-center font-mono text-[10px] text-muted-foreground')}>{index + 1}</td>
      <td className={cn(pad, 'text-center')}>
        <Checkbox checked={selected} onCheckedChange={() => onToggle()} />
      </td>
      {columns.map((col) => {
        const value = row[col.key] ?? ''
        if (isImageCol(col) && value) {
          return (
            <td key={col.key} className={pad}>
              <img src={value} alt="" className="size-7 rounded border object-cover" />
            </td>
          )
        }
        if (isLinkCol(col) && value) {
          return (
            <td key={col.key} className={pad}>
              <a href={value} target="_blank" rel="noreferrer" className="line-clamp-1 text-orange-600 hover:underline">
                {value.replace(/^https?:\/\//, '').slice(0, 48)}
              </a>
            </td>
          )
        }
        return (
          <td
            key={col.key}
            className={cn(pad, 'max-w-[12rem] truncate')}
            title={value}
            onClick={onOpen}
            onDoubleClick={() => void navigator.clipboard.writeText(value)}
          >
            {value || <span className="text-muted-foreground">—</span>}
          </td>
        )
      })}
      <td className={pad}>
        <button type="button" className="text-muted-foreground hover:text-foreground" title="Copy row TSV" onClick={onCopy}>
          <CopyIcon className="size-3" />
        </button>
      </td>
    </>
  )
  if (asCells) return cells
  return <table className="w-full text-[11px]"><tbody><tr>{cells}</tr></tbody></table>
}
