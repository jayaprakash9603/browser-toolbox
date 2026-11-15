import { useState } from 'react'
import { CrosshairIcon } from 'lucide-react'

import type {
  ScrapeColumn,
  ScrapeColumnAttr,
  ScrapeColumnDataType,
  ScrapeTransform,
  ScrapeTransformId,
} from '@/core/scraper'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

const ATTRS: { value: ScrapeColumnAttr; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'href', label: 'Link URL' },
  { value: 'src', label: 'Image URL' },
  { value: 'alt', label: 'Image alt' },
  { value: 'title', label: 'Title attribute' },
  { value: 'attr', label: 'HTML attribute' },
]

const TYPES: { value: ScrapeColumnDataType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'url', label: 'URL' },
  { value: 'image', label: 'Image' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'email', label: 'Email' },
  { value: 'custom', label: 'Custom' },
]

const TRANSFORMS: { id: ScrapeTransformId; label: string }[] = [
  { id: 'trim', label: 'Trim whitespace' },
  { id: 'normalizeWhitespace', label: 'Normalize whitespace' },
  { id: 'removeLineBreaks', label: 'Remove line breaks' },
  { id: 'extractUrl', label: 'Extract URL' },
  { id: 'extractEmail', label: 'Extract email' },
  { id: 'toNumber', label: 'Convert to number' },
  { id: 'normalizeDate', label: 'Normalize date' },
  { id: 'lower', label: 'Lowercase' },
  { id: 'upper', label: 'Uppercase' },
  { id: 'title', label: 'Title case' },
  { id: 'replace', label: 'Replace text' },
  { id: 'prefix', label: 'Prefix' },
  { id: 'suffix', label: 'Suffix' },
]

export interface ColumnDraft {
  key?: string
  label: string
  relativeSelector: string
  attr: ScrapeColumnAttr
  attributeName?: string
  dataType?: ScrapeColumnDataType
  transformIds: ScrapeTransformId[]
  transforms?: ScrapeTransform[]
  sample?: string
  matchCount?: number
}

interface Props {
  open: boolean
  draft: ColumnDraft | null
  onOpenChange: (open: boolean) => void
  onPick: () => void
  onSave: (column: ScrapeColumn) => void
}

export function ColumnDialog({ open, draft, onOpenChange, onPick, onSave }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {draft ? (
        <ColumnDialogForm key={`${draft.key ?? 'new'}:${draft.relativeSelector}:${draft.sample ?? ''}`} draft={draft} onPick={onPick} onSave={onSave} onClose={() => onOpenChange(false)} />
      ) : null}
    </Dialog>
  )
}

function ColumnDialogForm({
  draft,
  onPick,
  onSave,
  onClose,
}: {
  draft: ColumnDraft
  onPick: () => void
  onSave: (column: ScrapeColumn) => void
  onClose: () => void
}) {
  const [label, setLabel] = useState(draft.label)
  const [selector, setSelector] = useState(draft.relativeSelector)
  const [attr, setAttr] = useState<ScrapeColumnAttr>(draft.attr)
  const [attributeName, setAttributeName] = useState(draft.attributeName ?? '')
  const [dataType, setDataType] = useState<ScrapeColumnDataType>(draft.dataType ?? 'text')
  const [transformIds, setTransformIds] = useState<ScrapeTransformId[]>(
    draft.transformIds.length ? draft.transformIds : ['trim'],
  )
  const [replaceFind, setReplaceFind] = useState(draft.transforms?.find((t) => t.id === 'replace')?.find ?? '')
  const [replaceWith, setReplaceWith] = useState(draft.transforms?.find((t) => t.id === 'replace')?.replace ?? '')
  const [prefixValue, setPrefixValue] = useState(draft.transforms?.find((t) => t.id === 'prefix')?.value ?? '')
  const [suffixValue, setSuffixValue] = useState(draft.transforms?.find((t) => t.id === 'suffix')?.value ?? '')

  const save = () => {
    const name = label.trim() || 'Column'
    onSave({
      key: draft.key ?? `col_${crypto.randomUUID()}`,
      label: name,
      relativeSelector: selector.trim(),
      attr,
      attributeName: attr === 'attr' ? attributeName.trim() || undefined : undefined,
      dataType,
      transforms: transformIds.map((id) => {
        if (id === 'replace') return { id, find: replaceFind, replace: replaceWith }
        if (id === 'prefix') return { id, value: prefixValue }
        if (id === 'suffix') return { id, value: suffixValue }
        return { id }
      }),
      order: 0,
    })
    onClose()
  }

  return (
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm">Configure column</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 text-xs">
          <div className="grid gap-1">
            <Label>Column label</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} className="h-8 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1">
              <Label>Extract</Label>
              <Select value={attr} onValueChange={(v) => setAttr(v as ScrapeColumnAttr)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ATTRS.map((a) => (
                    <SelectItem key={a.value} value={a.value}>
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label>Data type</Label>
              <Select value={dataType} onValueChange={(v) => setDataType(v as ScrapeColumnDataType)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPES.map((a) => (
                    <SelectItem key={a.value} value={a.value}>
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {attr === 'attr' && (
            <div className="grid gap-1">
              <Label>Attribute name</Label>
              <Input
                value={attributeName}
                onChange={(e) => setAttributeName(e.target.value)}
                placeholder="data-id"
                className="h-8 font-mono text-xs"
              />
            </div>
          )}
          <div className="grid gap-1">
            <div className="flex items-center justify-between">
              <Label>Child CSS selector</Label>
              <span className="font-mono text-[10px] text-orange-600">Relative to row</span>
            </div>
            <div className="flex gap-1.5">
              <Input
                value={selector}
                onChange={(e) => setSelector(e.target.value)}
                className="h-8 flex-1 font-mono text-xs"
              />
              <Button type="button" size="xs" variant="outline" onClick={onPick}>
                <CrosshairIcon className="size-3.5 text-orange-600" />
                Click
              </Button>
            </div>
          </div>
          {draft?.matchCount != null && (
            <p className="rounded-md border bg-muted/40 px-2 py-1.5 text-[11px] text-emerald-700">
              {draft.matchCount} row{draft.matchCount === 1 ? '' : 's'} on page
              {draft.sample ? ` · Preview: “${draft.sample.slice(0, 80)}”` : ''}
            </p>
          )}
          <div className="grid gap-1">
            <Label>Transforms</Label>
            <div className="flex flex-wrap gap-1">
              {TRANSFORMS.map((tr) => {
                const on = transformIds.includes(tr.id)
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      setTransformIds((prev) => (on ? prev.filter((id) => id !== tr.id) : [...prev, tr.id]))
                    }
                    className={`rounded-md border px-2 py-1 text-[10px] ${on ? 'border-orange-500 bg-orange-50 text-orange-800' : 'border-border text-muted-foreground'}`}
                  >
                    {tr.label}
                  </button>
                )
              })}
            </div>
            {transformIds.includes('replace') && (
              <div className="grid grid-cols-2 gap-1.5">
                <Input value={replaceFind} onChange={(e) => setReplaceFind(e.target.value)} placeholder="Find" className="h-7 text-[10px]" />
                <Input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} placeholder="Replace with" className="h-7 text-[10px]" />
              </div>
            )}
            {transformIds.includes('prefix') && (
              <Input value={prefixValue} onChange={(e) => setPrefixValue(e.target.value)} placeholder="Prefix text" className="h-7 text-[10px]" />
            )}
            {transformIds.includes('suffix') && (
              <Input value={suffixValue} onChange={(e) => setSuffixValue(e.target.value)} placeholder="Suffix text" className="h-7 text-[10px]" />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="sm" className="bg-orange-600 hover:bg-orange-700" onClick={save}>
            Save column
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}
