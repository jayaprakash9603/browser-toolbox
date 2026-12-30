import './mindmap.css'
import './i18n'

import { ExternalLinkIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  createEmptyDocument,
  createMap,
  listMaps,
  trashMap,
  type MindMapRecord,
} from '@/core/mindmap'
import { mindMapPageUrl } from '@/core/mindmap/page'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'

import { useProductivityTool } from '../_shared'

/** Opens a map in its own full tab. The side panel only lists and creates maps. */
function openMapInTab(id: string) {
  void chrome.tabs.create({ url: mindMapPageUrl(id) })
}

export default function MindMapTool() {
  const { t } = useTranslation()
  const tool = useProductivityTool('productivity.mind-map')
  const [maps, setMaps] = useState<MindMapRecord[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    listMaps()
      .then(setMaps)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleNew = async () => {
    setError(null)
    try {
      const record = await createMap(createEmptyDocument(t('mindmap.newTitle')))
      openMapInTab(record.id)
      refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  const handleTrash = async (id: string) => {
    await trashMap(id)
    refresh()
  }

  return (
    <ToolPage tool={tool}>
      <div className="mindmap-simulator mx-auto flex w-full max-w-md flex-col gap-4 p-1">
        <Button type="button" onClick={() => void handleNew()}>
          <PlusIcon className="size-4" aria-hidden="true" />
          {t('mindmap.gallery.new')}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {maps === null ? (
          <p className="text-sm text-muted-foreground">{t('mindmap.loading')}</p>
        ) : null}
        {maps && maps.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('mindmap.gallery.empty')}</p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {(maps ?? []).map((record) => (
            <li
              key={record.id}
              className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{record.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(record.updatedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openMapInTab(record.id)}
                >
                  <ExternalLinkIcon className="size-4" aria-hidden="true" />
                  {t('mindmap.gallery.open')}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('mindmap.gallery.trash', { title: record.title })}
                  onClick={() => void handleTrash(record.id)}
                >
                  <Trash2Icon className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </ToolPage>
  )
}
