import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  exportDocument,
  lossesFor,
  type ExportFormat,
  type LossItem,
} from '@/core/mindmap/io/export'
import { exportMindMapPdf } from '@/core/mindmap/io/pdf'
import { downloadBlobFile, downloadText, fileBaseName } from '@/core/mindmap/io/download'
import type { MindMapDocument } from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'

type MenuFormat = ExportFormat | 'pdf'

const FORMATS: readonly MenuFormat[] = ['json', 'yaml', 'markdown', 'text', 'opml', 'pdf']

interface PendingExport {
  format: MenuFormat
  losses: LossItem[]
  perform: () => Promise<void>
}

/**
 * Export actions. Lossy formats show what they will drop and wait for confirmation; lossless
 * formats (JSON, YAML) download straight away.
 */
export function ExportMenu({
  disabled,
  getDocument,
}: {
  disabled: boolean
  getDocument: () => MindMapDocument | null
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<PendingExport | null>(null)

  const labelFor = (format: MenuFormat) =>
    ({
      json: t('mindmap.io.exportJson'),
      yaml: t('mindmap.io.exportYaml'),
      markdown: t('mindmap.io.exportMarkdown'),
      text: t('mindmap.io.exportText'),
      opml: t('mindmap.io.exportOpml'),
      pdf: t('mindmap.io.exportPdf'),
    })[format]

  const lossLabel = (item: LossItem) =>
    `${t(`mindmap.io.loss.${item.feature}`)}${item.count > 1 ? ` (${item.count})` : ''}`

  const run = (format: MenuFormat) => {
    const document = getDocument()
    if (!document) return
    const base = fileBaseName(document.title ?? document.root.text)
    const losses = lossesFor(document, format)

    let perform: () => Promise<void>
    if (format === 'pdf') {
      perform = async () => downloadBlobFile(`${base}.pdf`, await exportMindMapPdf(document))
    } else {
      const result = exportDocument(document, format)
      const filename = `${base}.${result.extension}`
      perform = async () => downloadText(filename, result.text, result.mime)
    }

    if (losses.length > 0) {
      setPending({ format, losses, perform })
      return
    }
    void perform()
  }

  const confirmPending = () => {
    if (!pending) return
    void pending.perform()
    setPending(null)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={disabled}>
            {t('mindmap.io.export')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {FORMATS.map((format) => (
            <DropdownMenuItem key={format} onSelect={() => run(format)}>
              {labelFor(format)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending ? t('mindmap.io.exportTitle', { format: labelFor(pending.format) }) : ''}
            </DialogTitle>
            <DialogDescription>{t('mindmap.io.exportLossy')}</DialogDescription>
          </DialogHeader>
          <ul className="list-inside list-disc text-sm">
            {pending?.losses.map((item) => (
              <li key={item.feature}>{lossLabel(item)}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {t('mindmap.io.cancel')}
            </Button>
            <Button type="button" onClick={confirmPending}>
              {t('mindmap.io.exportAnyway')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
