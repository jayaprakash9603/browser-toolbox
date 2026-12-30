import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createBackupBundle } from '@/core/mindmap/backup'
import { downloadText } from '@/core/mindmap/io/download'
import { diffDocuments, type DiffItem } from '@/core/mindmap/diff'
import { getMap } from '@/core/mindmap/repository'
import { restoreVersion, parseVersionDocument } from '@/core/mindmap/restore'
import { listVersions, type MindMapVersionRecord } from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

/**
 * Version history for one map: compare an older version with the current one, restore it, or download
 * a backup of every map. A restore keeps the replaced content as a `restore` version first.
 */
export function VersionsDialog({
  open,
  mapId,
  onOpenChange,
  beforeApply,
  onRestored,
}: {
  open: boolean
  mapId: string
  onOpenChange: (open: boolean) => void
  beforeApply: () => Promise<void>
  onRestored: () => void
}) {
  const { t } = useTranslation()
  const [versions, setVersions] = useState<MindMapVersionRecord[]>([])
  const [compare, setCompare] = useState<{ id: string; items: DiffItem[] } | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void listVersions(mapId).then((list) => {
      if (!cancelled) setVersions(list)
    })
    return () => {
      cancelled = true
    }
  }, [open, mapId])

  const reset = () => {
    setCompare(null)
    setConfirmId(null)
    setError(null)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const runCompare = async (version: MindMapVersionRecord) => {
    setError(null)
    const current = await getMap(mapId)
    const older = parseVersionDocument(version.document)
    const now = current ? parseVersionDocument(current.document) : null
    if (!older.ok || !now || !now.ok) {
      setError(t('mindmap.versions.unreadable'))
      return
    }
    setCompare({ id: version.id, items: diffDocuments(older.document, now.document) })
  }

  const runRestore = async (versionId: string) => {
    setBusy(true)
    setError(null)
    try {
      await beforeApply()
      await restoreVersion(mapId, versionId)
      onRestored()
      handleOpenChange(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  const downloadBackup = async () => {
    const text = await createBackupBundle()
    const day = new Date().toISOString().slice(0, 10)
    downloadText(`mind-maps-backup-${day}.json`, text, 'application/json')
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('mindmap.versions.title')}</DialogTitle>
          <DialogDescription>{t('mindmap.versions.description')}</DialogDescription>
        </DialogHeader>

        {versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('mindmap.versions.empty')}</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-auto text-sm">
            {versions.map((version) => (
              <li
                key={version.id}
                className="flex items-center justify-between gap-2 rounded border px-2 py-1"
              >
                <span className="min-w-0 truncate">
                  {new Date(version.createdAt).toLocaleString()} ·{' '}
                  {t(`mindmap.versions.reason.${version.reason}`)}
                </span>
                <span className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void runCompare(version)}
                  >
                    {t('mindmap.versions.compare')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmId(version.id)}
                  >
                    {t('mindmap.versions.restore')}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}

        {compare ? (
          <div className="space-y-1 rounded border p-2 text-sm" aria-live="polite">
            <p className="font-medium">{t('mindmap.versions.compareTitle')}</p>
            {compare.items.length === 0 ? (
              <p className="text-muted-foreground">{t('mindmap.versions.noDifferences')}</p>
            ) : (
              <ul className="list-disc space-y-0.5 pl-4">
                {compare.items.map((item, index) => (
                  <li key={index}>
                    {t(`mindmap.versions.diff.${item.kind}`)} ·{' '}
                    {t(`mindmap.versions.scope.${item.scope}`)}: {item.label}
                    {item.detail ? ` (${item.detail})` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {confirmId ? (
          <div role="alert" className="space-y-2 rounded border border-destructive/50 p-2 text-sm">
            <p>{t('mindmap.versions.confirmBody')}</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void runRestore(confirmId)}
              >
                {t('mindmap.versions.confirmRestore')}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setConfirmId(null)}>
                {t('mindmap.io.cancel')}
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void downloadBackup()}>
            {t('mindmap.versions.backup')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
