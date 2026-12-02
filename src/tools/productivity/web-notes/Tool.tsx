import './i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadIcon, UploadIcon } from 'lucide-react'

import { sendMessage } from '@/core/messaging'
import { requestAllSitesAccess } from '@/core/permissions/siteAccess'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import {
  commentsToCsv,
  estimateWebNotesUsage,
  pageIdFor,
  parsePageUrl,
  summarizeComments,
  WEB_NOTES_ROUTE,
} from '@/core/webNotes'
import { useWebNotes } from '@/features/webNotes/useWebNotes'
import { SiteAccessBar } from '@/features/site-access/SiteAccessBar'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'
import { useToast } from '@/shared/components/toast/useToast'
import { useProductivityTool } from '../_shared'

import { WebNotesSettingsForm } from './SettingsForm'

export default function WebNotesTool() {
  const { t } = useTranslation()
  const tool = useProductivityTool('productivity.web-notes')
  const { settings, pages, refresh, patchSettings } = useWebNotes()
  const { show } = useToast()
  const importRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<{ url?: string; title?: string; id?: number }>({})
  const [confirm, setConfirm] = useState<'page' | 'all' | null>(null)
  const [usage, setUsage] = useState<{ bytes: number; comments: number; pages: number } | null>(null)
  const [moveFrom, setMoveFrom] = useState('')

  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([active]) => {
      setTab({ url: active?.url, title: active?.title, id: active?.id })
    })
    void estimateWebNotesUsage().then(setUsage)
  }, [pages])

  const current = useMemo(() => {
    const parsed = tab.url ? parsePageUrl(tab.url) : null
    if (!parsed || !settings) return undefined
    const id = pageIdFor(parsed, settings.urlMatchingMode)
    return pages.find((record) => record.page.id === id)
  }, [pages, settings, tab.url])
  const domain = useMemo(() => {
    const parsed = tab.url ? parsePageUrl(tab.url) : null
    if (!parsed) return undefined
    return pages.find((record) => record.page.id === `d:${parsed.hostname}`)
  }, [pages, tab.url])
  const summary = summarizeComments(pages.flatMap((record) => record.comments))
  const unsupported = Boolean(tab.url && isRestrictedCaptureUrl(tab.url))

  if (!settings) return null

  const enable = async (enabled: boolean) => {
    if (enabled) await requestAllSitesAccess()
    await patchSettings({ enabled })
  }

  const openOnPage = async () => {
    await sendMessage({ type: 'WEB_NOTES_ENSURE_OVERLAY', intent: 'view', tabId: tab.id })
  }

  const exportJson = async () => {
    const payload = await sendMessage<unknown>({ type: 'WEB_NOTES_EXPORT' })
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    download(blob, 'web-notes.json')
    show(t('webNotes.panel.exported'))
  }

  const exportCsv = () => {
    const blob = new Blob([commentsToCsv(pages)], { type: 'text/csv' })
    download(blob, 'web-notes.csv')
  }

  return (
    <ToolPage tool={tool}>
      <SiteAccessBar />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        <p className="text-sm text-muted-foreground">{t('webNotes.panel.subtitle')}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => void openOnPage()}>
            {t('webNotes.panel.openPage')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void exportJson()}>
            <DownloadIcon className="size-3.5" /> {t('webNotes.panel.exportJson')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={exportCsv}>
            {t('webNotes.panel.exportCsv')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => importRef.current?.click()}>
            <UploadIcon className="size-3.5" /> {t('webNotes.panel.importJson')}
          </Button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              if (!file) return
              const json = await file.text()
              const result = await sendMessage<{ ok?: boolean }>({ type: 'WEB_NOTES_IMPORT', json })
              show(result?.ok ? t('webNotes.panel.imported') : t('webNotes.panel.quota'))
              void refresh()
              event.target.value = ''
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {t('webNotes.storage.usage', {
            comments: usage?.comments ?? summary.total,
            pages: usage?.pages ?? pages.length,
            size: formatBytes(usage?.bytes ?? 0),
          })}
        </p>
        {unsupported ? <p className="text-sm text-muted-foreground">{t('webNotes.panel.unsupported')}</p> : null}
        <p className="text-xs text-muted-foreground">
          {t('webNotes.panel.summary')}: {summary.open} open · {summary.resolved} resolved · {summary.notes} notes
        </p>
        <section className="rounded-xl border bg-card p-3">
          <h2 className="text-sm font-semibold">{tab.title || t('webNotes.panel.pageComments')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{tab.url}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {(current?.comments.filter((item) => !item.isDeleted) ?? []).map((comment) => (
              <li key={comment.id} className="rounded-md border px-3 py-2 text-sm">
                <p className="font-medium">{comment.content}</p>
                {comment.selectedText ? <p className="text-xs text-muted-foreground">“{comment.selectedText}”</p> : null}
              </li>
            ))}
            {!current?.comments.some((item) => !item.isDeleted) ? (
              <li className="text-sm text-muted-foreground">{t('webNotes.panel.empty')}</li>
            ) : null}
          </ul>
          {domain?.comments.some((item) => !item.isDeleted) ? (
            <>
              <h3 className="mt-4 text-sm font-semibold">{t('webNotes.panel.domainNotes')}</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {domain.comments
                  .filter((item) => !item.isDeleted)
                  .map((comment) => (
                    <li key={comment.id} className="rounded-md border px-3 py-2 text-sm">
                      <p className="font-medium">{comment.content}</p>
                    </li>
                  ))}
              </ul>
            </>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirm('page')} disabled={!current}>
              {t('webNotes.panel.clearPage')}
            </Button>
            <Button type="button" size="sm" variant="destructive" onClick={() => setConfirm('all')}>
              {t('webNotes.panel.clearAll')}
            </Button>
          </div>
        </section>
        <section className="rounded-xl border bg-card p-3">
          <h2 className="text-sm font-semibold">{t('webNotes.panel.move')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('webNotes.panel.moveHint')}</p>
          <select
            className="mt-2 w-full rounded-md border bg-background px-2 py-1.5 text-sm"
            value={moveFrom}
            onChange={(event) => setMoveFrom(event.target.value)}
            aria-label={t('webNotes.panel.fromPage')}
          >
            <option value="">{t('webNotes.panel.fromPage')}</option>
            {pages
              .filter((record) => record.page.id !== current?.page.id)
              .map((record) => (
                <option key={record.page.id} value={record.page.id}>
                  {record.page.title}
                </option>
              ))}
          </select>
          <Button
            type="button"
            size="sm"
            className="mt-2"
            disabled={!moveFrom || !current}
            onClick={async () => {
              await sendMessage({ type: 'WEB_NOTES_MOVE_PAGE', fromPageId: moveFrom, toPageId: current!.page.id })
              setMoveFrom('')
              void refresh()
            }}
          >
            {t('webNotes.panel.move')}
          </Button>
        </section>
        <WebNotesSettingsForm
          settings={settings}
          onChange={(patch) => {
            if (patch.enabled != null) void enable(patch.enabled)
            else void patchSettings(patch)
          }}
        />
      </div>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'all' ? t('webNotes.panel.confirmClearAll') : t('webNotes.panel.confirmClearPage')}
        description={confirm === 'all' ? t('webNotes.panel.confirmClearAll') : t('webNotes.panel.confirmClearPage')}
        confirmLabel={t('webNotes.panel.clearPage')}
        destructive
        onConfirm={() => {
          if (confirm === 'all') void sendMessage({ type: 'WEB_NOTES_CLEAR_ALL' })
          else if (current) void sendMessage({ type: 'WEB_NOTES_CLEAR_PAGE', pageId: current.page.id })
          setConfirm(null)
          void refresh()
        }}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
      />
    </ToolPage>
  )
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

void WEB_NOTES_ROUTE
