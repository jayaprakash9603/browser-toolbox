import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckSquareIcon,
  DownloadIcon,
  FolderPlusIcon,
  LayoutGridIcon,
  ListIcon,
  LoaderCircleIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from 'lucide-react'

import { recordingsToZip, recordingsZipFilename } from '@/core/recorder/export'
import { formatBytes, formatDuration } from '@/core/recorder/format'
import { filterRecordings, searchRecordings, sortRecordings } from '@/core/recorder/library'
import {
  createFolder,
  deleteFolder,
  deleteRecording,
  deleteRecordings,
  duplicateRecording,
  getRecordingBlob,
  moveRecording,
  notifyRecordingsChanged,
  patchRecording,
  renameFolder,
  renameRecording,
} from '@/core/recorder/store'
import type { LibraryFilter, LibrarySort, LibraryView, RecordingFolder, RecordingMeta } from '@/core/recorder/types'
import { DEFAULT_RECORDER_SETTINGS, loadRecorderSettings, saveRecorderSettings } from '@/core/recorder/settings'
import { downloadBlobInExtension } from '@/core/screenshot/export'
import { downloadBlob } from '@/features/netmon/download'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select'
import { cn } from '@/shared/utils/cn'
import { afterModalClose } from '@/shared/utils/pointerLock'

import { RecordingCaptions } from './RecordingCaptions'
import { RecordingCard, type LibraryAction } from './RecordingCard'
import { RecordingEditor } from './RecordingEditor'
import { RecordingPreview } from './RecordingPreview'
import { downloadRecording, libraryPathWithoutPreview, localRecordingUrl, shareRecording } from './recordingMedia'
import { useRecordingFolders, useRecordingUsage, useRecordings } from './useRecorder'

const SORTS: { value: LibrarySort; labelKey: string }[] = [
  { value: 'newest', labelKey: 'recorder.library.sortNewest' },
  { value: 'oldest', labelKey: 'recorder.library.sortOldest' },
  { value: 'name-asc', labelKey: 'recorder.library.sortNameAsc' },
  { value: 'name-desc', labelKey: 'recorder.library.sortNameDesc' },
  { value: 'longest', labelKey: 'recorder.library.sortLongest' },
  { value: 'shortest', labelKey: 'recorder.library.sortShortest' },
  { value: 'largest', labelKey: 'recorder.library.sortLargest' },
  { value: 'smallest', labelKey: 'recorder.library.sortSmallest' },
]

function params() {
  return new URLSearchParams(window.location.search)
}

function triggerZipDownload(zip: Blob, filename: string) {
  if (typeof chrome?.downloads?.download === 'function') return downloadBlobInExtension(zip, filename)
  downloadBlob(zip, filename)
  return Promise.resolve()
}

export function RecordingViewer() {
  const { t } = useTranslation()
  const { recordings, refresh } = useRecordings()
  const { folders } = useRecordingFolders()
  const usage = useRecordingUsage()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [view, setView] = useState<LibraryView>(DEFAULT_RECORDER_SETTINGS.libraryView)
  const [sort, setSort] = useState<LibrarySort>(DEFAULT_RECORDER_SETTINGS.librarySort)
  const [previewId, setPreviewId] = useState<string | null>(() => params().get('id'))
  const [editId, setEditId] = useState<string | null>(() => params().get('edit'))
  const [captionsId, setCaptionsId] = useState<string | null>(null)
  const [renameId, setRenameId] = useState<string | null>(() => (params().get('rename') === '1' ? params().get('id') : null))
  const [moveId, setMoveId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [folderDialog, setFolderDialog] = useState<'create' | 'rename' | null>(null)
  const [folderName, setFolderName] = useState('')
  const [renameValue, setRenameValue] = useState('')
  const [notice, setNotice] = useState('')
  const [shareId, setShareId] = useState<string | null>(null)
  const [deleteFolderOpen, setDeleteFolderOpen] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [zipping, setZipping] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const forgetPreviewQuery = () => {
    const next = libraryPathWithoutPreview(window.location.pathname, window.location.search, window.location.hash)
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next === current) return
    window.history.replaceState(null, '', next)
  }

  useEffect(() => {
    forgetPreviewQuery()
    void loadRecorderSettings().then((settings) => {
      setView(settings.libraryView)
      setSort(settings.librarySort)
    })
  }, [])

  const closePreview = () => {
    setPreviewId(null)
    forgetPreviewQuery()
  }
  const closeEditor = () => {
    setEditId(null)
    forgetPreviewQuery()
  }
  const closeRename = () => {
    setRenameId(null)
    forgetPreviewQuery()
  }

  const items = useMemo(() => {
    const searched = searchRecordings(recordings, folders, query)
    const filtered = filterRecordings(searched, filter, folderId)
    return sortRecordings(filtered, sort)
  }, [recordings, folders, query, filter, folderId, sort])

  const totals = useMemo(
    () => ({
      duration: recordings.reduce((sum, item) => sum + item.durationMs, 0),
      later: recordings.filter((item) => item.watchLater).length,
    }),
    [recordings],
  )

  const isNarrowed = query.trim() !== '' || filter !== 'all' || folderId !== null

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === 'Escape' && event.target === searchRef.current) {
        setQuery('')
      } else if (event.key === 'Escape' && selectMode && !typing) {
        setSelectMode(false)
        setPicked(new Set())
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && selectMode && !typing) {
        event.preventDefault()
        setPicked(new Set(items.map((item) => item.id)))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectMode, items])

  const selected = (id: string | null) => recordings.find((item) => item.id === id) ?? null

  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3500)
  }

  const persistView = (next: LibraryView) => {
    setView(next)
    void saveRecorderSettings({ libraryView: next })
  }
  const persistSort = (next: LibrarySort) => {
    setSort(next)
    void saveRecorderSettings({ librarySort: next })
  }

  const startNew = async () => {
    const settings = await loadRecorderSettings()
    const response = (await chrome.runtime.sendMessage({
      type: 'RECORDER_START',
      source: settings.defaultSource,
      settings,
    })) as { ok?: boolean; error?: string } | undefined
    if (response && response.ok === false) flash(response.error ?? t('recorder.start'))
  }

  const leaveSelectMode = () => {
    setSelectMode(false)
    setPicked(new Set())
  }

  const togglePicked = (id: string) => {
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const pickedRecordings = () => recordings.filter((item) => picked.has(item.id))

  const downloadSelectedZip = async () => {
    const targets = pickedRecordings()
    if (!targets.length) return
    setZipping(true)
    try {
      await triggerZipDownload(await recordingsToZip(targets), recordingsZipFilename())
    } finally {
      setZipping(false)
    }
  }

  const toggleWatchLaterForSelected = async () => {
    const targets = pickedRecordings()
    if (!targets.length) return
    const allLater = targets.every((item) => item.watchLater)
    await Promise.all(targets.map((item) => patchRecording(item.id, { watchLater: !allLater })))
    notifyRecordingsChanged()
  }

  const deleteSelected = async () => {
    const ids = [...picked]
    if (!ids.length) return
    await deleteRecordings(ids)
    notifyRecordingsChanged()
    setBulkDeleteOpen(false)
    leaveSelectMode()
    refresh()
  }

  const runAction = async (id: string, action: LibraryAction) => {
    const recording = selected(id)
    if (!recording) return
    if (action === 'preview') setPreviewId(id)
    if (action === 'edit') setEditId(id)
    if (action === 'captions') setCaptionsId(id)
    if (action === 'rename') {
      setRenameValue(recording.name)
      setRenameId(id)
    }
    if (action === 'move') setMoveId(id)
    if (action === 'copy') {
      await duplicateRecording(id)
      refresh()
    }
    if (action === 'download') {
      const blob = await getRecordingBlob(recording.id, recording.mimeType)
      downloadRecording(recording, blob)
    }
    if (action === 'watchLater') {
      await patchRecording(id, { watchLater: !recording.watchLater })
      notifyRecordingsChanged()
    }
    if (action === 'delete') setDeleteId(id)
    if (action === 'share') {
      const blob = await getRecordingBlob(recording.id, recording.mimeType)
      const result = await shareRecording(recording, blob)
      if (result !== 'shared') setShareId(id)
    }
    if (action === 'link') {
      try {
        await navigator.clipboard.writeText(localRecordingUrl(id))
        flash(t('recorder.link.copied'))
      } catch {
        flash(t('recorder.link.none'))
      }
    }
  }

  const clearFilters = () => {
    setQuery('')
    setFilter('all')
    setFolderId(null)
  }

  const filters: { value: LibraryFilter; label: string; count: number }[] = [
    { value: 'all', label: t('recorder.library.filterAll'), count: recordings.length },
    { value: 'mine', label: t('recorder.library.filterMine'), count: recordings.length },
    { value: 'watchLater', label: t('recorder.library.filterLater'), count: totals.later },
  ]

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background">
              <VideoIcon className="size-4" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">{t('recorder.library.title')}</h1>
          </div>
          <Button onClick={() => void startNew()}>
            <PlusIcon className="size-4" />
            {t('recorder.library.newVideo')}
          </Button>
        </div>
      </header>

      <div className="sticky top-16 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {filters.map((item) => (
                <Button
                  key={item.value}
                  size="sm"
                  variant={filter === item.value ? 'default' : 'outline'}
                  className="rounded-full"
                  onClick={() => setFilter(item.value)}
                >
                  {item.label}
                  <span className={cn('tabular-nums text-xs', filter === item.value ? 'opacity-80' : 'text-muted-foreground')}>{item.count}</span>
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('recorder.library.stats', { count: recordings.length, duration: formatDuration(totals.duration) })}
              <span className="mx-1.5">·</span>
              {t('recorder.library.storage', {
                used: formatBytes(usage.used),
                quota: usage.quota ? t('recorder.library.storageQuota', { quota: formatBytes(usage.quota) }) : '',
              })}
            </p>
          </div>

          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="relative max-w-xl flex-1">
              <Input
                id="library-search"
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('recorder.library.search')}
                title={t('recorder.library.searchHint')}
                className="rounded-xl pr-16"
              />
              {query && (
                <button
                  type="button"
                  className="absolute top-1/2 right-9 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label={t('recorder.library.searchClear')}
                  onClick={() => setQuery('')}
                >
                  <XIcon className="size-3.5" />
                </button>
              )}
              <SearchIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => { setFolderName(''); setFolderDialog('create') }}>
                <FolderPlusIcon className="size-4" />
                {t('recorder.library.newFolder')}
              </Button>
              <Select value={folderId ?? 'all'} onValueChange={(value) => setFolderId(value === 'all' ? null : value)}>
                <SelectTrigger className="w-44 rounded-xl" aria-label={t('recorder.library.folder')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('recorder.library.unorganized')}</SelectItem>
                  {folders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(value) => persistSort(value as LibrarySort)}>
                <SelectTrigger className="w-[11rem] rounded-xl" aria-label={t('recorder.library.sort')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORTS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {t(item.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex rounded-xl border p-1">
                <Button variant={view === 'grid' ? 'secondary' : 'ghost'} size="icon-xs" aria-label={t('recorder.library.grid')} onClick={() => persistView('grid')}>
                  <LayoutGridIcon className="size-4" />
                </Button>
                <Button variant={view === 'list' ? 'secondary' : 'ghost'} size="icon-xs" aria-label={t('recorder.library.list')} onClick={() => persistView('list')}>
                  <ListIcon className="size-4" />
                </Button>
              </div>
              <Button
                variant={selectMode ? 'secondary' : 'outline'}
                className="rounded-xl"
                disabled={recordings.length === 0}
                onClick={() => (selectMode ? leaveSelectMode() : setSelectMode(true))}
              >
                <CheckSquareIcon className="size-4" />
                {selectMode ? t('recorder.viewer.doneSelecting') : t('recorder.viewer.select')}
              </Button>
            </div>
          </div>

          {selectMode && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm">
              <span className="font-medium">{t('recorder.viewer.selectedCount', { count: picked.size })}</span>
              <Button size="xs" variant="ghost" onClick={() => setPicked(new Set(items.map((item) => item.id)))}>
                {t('recorder.viewer.selectVisible')}
              </Button>
              <Button size="xs" variant="ghost" disabled={!picked.size} onClick={() => setPicked(new Set())}>
                {t('recorder.viewer.selectNone')}
              </Button>
              <span className="flex-1" />
              <Button size="xs" variant="outline" disabled={!picked.size || zipping} onClick={() => void downloadSelectedZip()}>
                {zipping ? <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden /> : <DownloadIcon className="size-3.5" aria-hidden />}
                {t('recorder.viewer.downloadZip', { count: picked.size })}
              </Button>
              <Button size="xs" variant="outline" disabled={!picked.size} onClick={() => void toggleWatchLaterForSelected()}>
                {t('recorder.menu.watchLater')}
              </Button>
              <Button size="xs" variant="outline" className="text-destructive" disabled={!picked.size} onClick={() => setBulkDeleteOpen(true)}>
                <Trash2Icon className="size-3.5" aria-hidden />
                {t('recorder.viewer.deleteSelected', { count: picked.size })}
              </Button>
            </div>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {notice && <p className="mb-4 text-sm font-medium text-emerald-600">{notice}</p>}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {isNarrowed ? t('recorder.library.showing', { shown: items.length, total: recordings.length }) : ''}
          </p>
          {folderId && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { setFolderName(folders.find((f) => f.id === folderId)?.name ?? ''); setFolderDialog('rename') }}>
                {t('recorder.library.renameFolder')}
              </Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDeleteFolderOpen(true)}>
                {t('recorder.library.deleteFolder')}
              </Button>
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border bg-card px-6 py-16 text-center">
            <VideoIcon className="mx-auto mb-3 size-10 text-muted-foreground" />
            <h2 className="text-lg font-semibold">
              {isNarrowed ? t('recorder.library.noMatch') : t('recorder.library.emptyTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isNarrowed ? t('recorder.library.noMatchBody') : t('recorder.library.emptyBody')}
            </p>
            {isNarrowed && (
              <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                {t('recorder.library.clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          <div
            className={cn(
              view === 'grid' ? 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : 'flex flex-col gap-2',
            )}
          >
            {items.map((recording) => (
              <RecordingCard
                key={recording.id}
                recording={recording}
                view={view}
                selectMode={selectMode}
                selected={picked.has(recording.id)}
                onOpen={setPreviewId}
                onToggleSelect={togglePicked}
                onAction={(id, action) => void runAction(id, action)}
              />
            ))}
          </div>
        )}
      </main>

      <RecordingPreview recording={selected(previewId)} onClose={closePreview} />
      <RecordingEditor recording={selected(editId)} onClose={closeEditor} />
      <RecordingCaptions recording={selected(captionsId)} onClose={() => setCaptionsId(null)} onSaved={refresh} />

      <Dialog open={Boolean(renameId)} onOpenChange={(open) => !open && closeRename()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('recorder.menu.rename')}</DialogTitle>
          </DialogHeader>
          <Input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} aria-label={t('recorder.viewer.name')} />
          <DialogFooter>
            <Button
              onClick={() => {
                if (renameId && renameValue.trim()) {
                  void renameRecording(renameId, renameValue.trim()).then(() => {
                    notifyRecordingsChanged()
                    setRenameId(null)
                  })
                }
              }}
            >
              {t('common.done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(moveId)} onOpenChange={(open) => !open && setMoveId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('recorder.folder.moveTitle')}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button variant="outline" onClick={() => moveId && void moveRecording(moveId, null).then(() => setMoveId(null))}>
              {t('recorder.folder.none')}
            </Button>
            {folders.map((folder: RecordingFolder) => (
              <Button key={folder.id} variant="outline" onClick={() => moveId && void moveRecording(moveId, folder.id).then(() => setMoveId(null))}>
                {folder.name}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(folderDialog)} onOpenChange={(open) => !open && setFolderDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{folderDialog === 'rename' ? t('recorder.library.renameFolder') : t('recorder.library.newFolder')}</DialogTitle>
          </DialogHeader>
          <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} aria-label={t('recorder.library.folderName')} />
          <DialogFooter>
            <Button
              onClick={() => {
                if (folderDialog === 'create') void createFolder(folderName).then(() => setFolderDialog(null))
                if (folderDialog === 'rename' && folderId) void renameFolder(folderId, folderName).then(() => setFolderDialog(null))
              }}
            >
              {t('common.done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(shareId)} onOpenChange={(open) => !open && setShareId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('recorder.menu.share')}</DialogTitle>
            <DialogDescription>{t('recorder.share.localOnly')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => {
                const recording = selected(shareId)
                if (!recording) return
                void getRecordingBlob(recording.id, recording.mimeType).then((blob) => downloadRecording(recording, blob))
                setShareId(null)
              }}
            >
              {t('recorder.share.export')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteFolderOpen}
        onOpenChange={setDeleteFolderOpen}
        title={t('recorder.library.deleteFolder')}
        description={t('recorder.library.deleteFolderBody')}
        confirmLabel={t('recorder.library.deleteFolder')}
        destructive
        onConfirm={() => {
          if (!folderId) return
          void deleteFolder(folderId).then(() => {
            setFolderId(null)
            setDeleteFolderOpen(false)
            afterModalClose()
          })
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title={t('recorder.viewer.deleteTitle')}
        description={t('recorder.viewer.deleteBody')}
        confirmLabel={t('recorder.viewer.delete')}
        destructive
        onConfirm={() => {
          if (!deleteId) return
          const id = deleteId
          void deleteRecording(id).then(() => {
            notifyRecordingsChanged()
            setDeleteId(null)
            afterModalClose()
          })
        }}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={t('recorder.viewer.deleteSelectedTitle')}
        description={t('recorder.viewer.deleteSelectedBody', { count: picked.size })}
        confirmLabel={t('recorder.viewer.delete')}
        destructive
        onConfirm={() => void deleteSelected()}
      />
    </div>
  )
}

export type { RecordingMeta }
