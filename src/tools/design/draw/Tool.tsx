import './i18n'
import './draw.css'

import {
  DownloadIcon,
  EllipsisVerticalIcon,
  ExternalLinkIcon,
  PenLineIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useRouter } from '@/app/router'
import {
  addLibraryItems,
  createDrawingRecord,
  createFolderRecord,
  deleteDrawingForever,
  deleteFolderForever,
  duplicateDrawing,
  getDrawingFiles,
  listDrawings,
  listFolders,
  openDrawPage,
  putDrawing,
  putFolder,
  restoreDrawing,
  restoreFolder,
  saveScene,
  setLastDrawingId,
  trashDrawing,
  trashFolderTree,
  type DrawDrawing,
  type DrawFolder,
} from '@/core/draw'
import { PAGE_DRAW_SESSION_KEY } from '@/core/draw/pageDrawState'
import { sendMessage } from '@/core/messaging/messageService'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { EmptyState } from '@/shared/components/EmptyState'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'
import { Segmented } from '@/shared/components/ui/segmented'
import { Switch } from '@/shared/components/ui/switch'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { useDesignTool } from '../_shared'

import { DrawSidebar } from './DrawSidebar'
import { NameDialog } from './NameDialog'
import { DrawingRow, PreviewCard } from './PreviewCard'
import {
  drawingIdFromSearch,
  folderById,
  galleryDrawings,
  openLibraryFromSearch,
  stripExtension,
  type DrawView,
} from './logic'
import { seedSampleLibrary } from './samples'
import { usePageDrawMovableToolbar, usePageDrawSeeThrough } from './usePageDrawSeeThrough'
import { usePendingDrawLibrary } from './usePendingLibrary'

const DrawCanvas = lazy(async () => {
  const mod = await import('./DrawCanvas')
  return { default: mod.DrawCanvas }
})

type NameDialogState =
  | { kind: 'drawing' }
  | { kind: 'folder' }
  | { kind: 'rename-drawing'; drawing: DrawDrawing }
  | { kind: 'rename-folder'; folder: DrawFolder }

type ConfirmState =
  | { kind: 'trash-drawing'; drawing: DrawDrawing }
  | { kind: 'trash-folder'; folder: DrawFolder }
  | { kind: 'delete-drawing'; drawing: DrawDrawing }
  | { kind: 'empty-trash' }

export default function DrawTool() {
  const { t } = useTranslation()
  const tool = useDesignTool('design.draw')
  const { search, navigate } = useRouter()
  const drawingId = drawingIdFromSearch(search)
  const openLibrary = openLibraryFromSearch(search)
  const fileRef = useRef<HTMLInputElement>(null)
  const [drawings, setDrawings] = useState<DrawDrawing[]>([])
  const [folders, setFolders] = useState<DrawFolder[]>([])
  const [view, setView] = useState<DrawView>('home')
  const [query, setQuery] = useState('')
  const [nameDialog, setNameDialog] = useState<NameDialogState | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [onPage, setOnPage] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [seeThrough, setSeeThrough] = usePageDrawSeeThrough()
  const [movableToolbar, setMovableToolbar] = usePageDrawMovableToolbar()
  const [panel, setPanel] = useState<'drawings' | 'settings'>('drawings')
  usePendingDrawLibrary((result) => {
    setNotice(
      result.added === 0
        ? t('draw.libraryAlready')
        : t('draw.importedLibrary', { count: result.added }),
    )
  })

  const reload = useCallback(async () => {
    const [nextDrawings, nextFolders] = await Promise.all([listDrawings(), listFolders()])
    setDrawings(nextDrawings)
    setFolders(nextFolders)
  }, [])

  useEffect(() => {
    let live = true
    void seedSampleLibrary()
      .then(() => Promise.all([listDrawings(), listFolders()]))
      .then(([nextDrawings, nextFolders]) => {
        if (!live) return
        setDrawings(nextDrawings)
        setFolders(nextFolders)
      })
    return () => {
      live = false
    }
  }, [drawingId])

  useEffect(() => {
    let live = true
    const refresh = () => {
      void sendMessage<{ enabled: boolean; tabId: number | null }>({ type: 'PAGE_DRAW_PANEL_GET' })
        .then((data) => {
          if (live) setOnPage(Boolean(data?.enabled))
        })
        .catch(() => {
          if (live) setOnPage(false)
        })
    }
    refresh()
    const tabs = chrome.tabs
    tabs?.onActivated?.addListener(refresh)
    tabs?.onUpdated?.addListener(refresh)
    const onSession = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: 'sync' | 'local' | 'managed' | 'session',
    ) => {
      if (area === 'session' && changes[PAGE_DRAW_SESSION_KEY]) refresh()
    }
    chrome.storage.onChanged.addListener(onSession)
    return () => {
      live = false
      tabs?.onActivated?.removeListener(refresh)
      tabs?.onUpdated?.removeListener(refresh)
      chrome.storage.onChanged.removeListener(onSession)
    }
  }, [])

  useEffect(() => {
    if (drawingId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'n' && event.key !== 'N') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      setNameDialog({ kind: 'drawing' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawingId])

  const openDrawing = useCallback(
    (drawing: DrawDrawing, options?: { openLibrary?: boolean }) => {
      void setLastDrawingId(drawing.id)
      const params = new URLSearchParams()
      params.set('id', drawing.id)
      if (options?.openLibrary) params.set('openLibrary', '1')
      navigate(`${tool.route}?${params.toString()}`)
    },
    [navigate, tool.route],
  )

  useEffect(() => {
    if (drawingId || !openLibrary) return
    const recent = drawings.find((drawing) => drawing.trashedAt == null)
    if (!recent) return
    openDrawing(recent, { openLibrary: true })
  }, [drawingId, openLibrary, drawings, openDrawing])

  const closeDrawing = useCallback(() => {
    navigate(tool.route)
  }, [navigate, tool.route])

  const active = drawings.find((drawing) => drawing.id === drawingId)
  const listed = useMemo(() => galleryDrawings(drawings, view, query), [drawings, view, query])
  const folderForCreate =
    view !== 'home' && view !== 'all' && view !== 'starred' && view !== 'trash' ? view : null
  const heading =
    view === 'home'
      ? t('draw.recent')
      : view === 'all'
        ? t('draw.all')
        : view === 'starred'
          ? t('draw.starred')
          : view === 'trash'
            ? t('draw.trash')
            : (folderById(folders, view)?.name ?? t('draw.drawings'))

  const createDrawing = async (name: string) => {
    const drawing = createDrawingRecord({ name, folderId: folderForCreate })
    await putDrawing(drawing)
    await reload()
    openDrawing(drawing)
  }

  const createFolder = async (name: string) => {
    await putFolder(createFolderRecord({ name, parentId: folderForCreate }))
    await reload()
  }

  const importFiles = async (files: File[]) => {
    const { inspectDrawFile } = await import('./importFile')
    let imported = 0
    let libraryAdded = 0
    let failed = 0
    for (const file of files) {
      try {
        const result = await inspectDrawFile(file)
        if (result.kind === 'library') {
          const { added } = await addLibraryItems(result.items)
          libraryAdded += added
          continue
        }
        const prepared = result.scene
        const drawing = createDrawingRecord({
          name: stripExtension(file.name),
          folderId: folderForCreate,
          data: prepared.data,
          searchText: prepared.searchText,
        })
        await putDrawing(drawing)
        if (prepared.files.length > 0) {
          await saveScene(drawing.id, {
            data: prepared.data,
            searchText: prepared.searchText,
            files: prepared.files.map((entry) => ({ ...entry, drawingId: drawing.id })),
          })
        }
        imported += 1
      } catch {
        failed += 1
      }
    }
    await reload()
    if (imported && libraryAdded) setNotice(t('draw.importMixed', { drawings: imported, library: libraryAdded }))
    else if (imported && failed) setNotice(t('draw.importPartial', { count: imported, failed }))
    else if (imported) setNotice(t('draw.imported', { count: imported }))
    else if (libraryAdded) setNotice(t('draw.importedLibrary', { count: libraryAdded }))
    else setNotice(t('draw.importNone'))
  }

  const exportCurrent = async (drawing: DrawDrawing) => {
    const { downloadFile, toExcalidrawFile } = await import('./exportFile')
    const files = await getDrawingFiles(drawing.id)
    downloadFile(toExcalidrawFile({ ...drawing, files }))
  }

  const exportListed = async () => {
    const { exportDrawings } = await import('./exportFile')
    const pack = await Promise.all(
      listed.filter((drawing) => drawing.trashedAt == null).map(async (drawing) => ({
        ...drawing,
        files: await getDrawingFiles(drawing.id),
      })),
    )
    if (pack.length === 0) return
    await exportDrawings(pack)
  }

  const onConfirm = async () => {
    if (!confirm) return
    if (confirm.kind === 'trash-drawing') {
      await trashDrawing(confirm.drawing.id)
      if (drawingId === confirm.drawing.id) closeDrawing()
    } else if (confirm.kind === 'trash-folder') {
      await trashFolderTree(confirm.folder.id, folders, drawings)
      if (view === confirm.folder.id) setView('all')
    } else if (confirm.kind === 'delete-drawing') {
      await deleteDrawingForever(confirm.drawing.id)
      if (drawingId === confirm.drawing.id) closeDrawing()
    } else {
      const trashed = drawings.filter((drawing) => drawing.trashedAt != null)
      for (const drawing of trashed) await deleteDrawingForever(drawing.id)
      for (const folder of folders.filter((entry) => entry.trashedAt != null)) {
        await deleteFolderForever(folder.id)
      }
    }
    await reload()
  }

  const nameInitial =
    nameDialog?.kind === 'rename-drawing'
      ? nameDialog.drawing.name
      : nameDialog?.kind === 'rename-folder'
        ? nameDialog.folder.name
        : ''

  const toggleOnPage = async (enabled: boolean) => {
    setOnPage(enabled)
    setPageError(null)
    try {
      const data = await sendMessage<{ enabled: boolean; error?: string }>({
        type: 'PAGE_DRAW_PANEL_SET',
        enabled,
      })
      setOnPage(Boolean(data?.enabled))
      if (data?.error) setPageError(t('draw.onPageUnavailable'))
    } catch {
      setOnPage(false)
      setPageError(t('draw.onPageUnavailable'))
    }
  }

  return (
    <ToolPage
      tool={tool}
      contentClassName="flex min-h-0 flex-col overflow-hidden px-0 pb-0 pt-0"
      actions={
        active ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="min-h-8"
            onClick={() => void openDrawPage(active.id)}
          >
            <ExternalLinkIcon />
            {t('draw.openTab')}
          </Button>
        ) : null
      }
    >
      <div className="flex shrink-0 items-center border-b px-3 py-2">
        <Segmented
          ariaLabel={t('draw.tabsLabel')}
          value={panel}
          onValueChange={setPanel}
          options={[
            { value: 'drawings', label: t('draw.drawings') },
            { value: 'settings', label: t('draw.settingsTab') },
          ]}
        />
      </div>
      {panel === 'settings' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-3">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t('draw.onPage')}</p>
              <p className="text-[11px] leading-snug text-muted-foreground">{t('draw.onPageHint')}</p>
            </div>
            <Button
              type="button"
              size="xs"
              className="min-h-8"
              variant={onPage ? 'outline' : 'default'}
              onClick={() => void toggleOnPage(!onPage)}
            >
              <PenLineIcon />
              {onPage ? t('draw.stopOnPage') : t('draw.startOnPage')}
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t('draw.showWebsite')}</p>
              <p className="text-[11px] leading-snug text-muted-foreground">{t('draw.showWebsiteHint')}</p>
            </div>
            <Switch
              checked={seeThrough}
              onCheckedChange={(value) => void setSeeThrough(value)}
              aria-label={t('draw.showWebsite')}
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t('draw.movableToolbar')}</p>
              <p className="text-[11px] leading-snug text-muted-foreground">{t('draw.movableToolbarHint')}</p>
            </div>
            <Switch
              checked={movableToolbar}
              onCheckedChange={(value) => void setMovableToolbar(value)}
              aria-label={t('draw.movableToolbar')}
            />
          </div>
        </div>
      ) : null}
      {pageError ? <p className="px-3 pt-2 text-xs text-destructive">{pageError}</p> : null}
      <input
        ref={fileRef}
        type="file"
        accept=".excalidraw,.excalidrawlib,.json,.png,.svg,application/json,application/vnd.excalidrawlib+json,image/png,image/svg+xml"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          if (files.length) void importFiles(files)
        }}
      />
      <div
        className={panel === 'settings' ? 'hidden' : 'relative flex min-h-0 flex-1'}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          const files = [...event.dataTransfer.files]
          if (files.length) void importFiles(files)
        }}
      >
        <DrawSidebar
          folders={folders}
          drawings={drawings}
          view={view}
          query={query}
          onQuery={setQuery}
          onView={(next) => {
            setView(next)
            if (drawingId) closeDrawing()
          }}
          onOpenDrawing={(drawing) => {
            setView('home')
            openDrawing(drawing)
          }}
          onNewDrawing={() => setNameDialog({ kind: 'drawing' })}
          onNewFolder={() => setNameDialog({ kind: 'folder' })}
        />
        {active ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-1 border-b px-2 py-1">
              <input
                value={active.name}
                aria-label={t('draw.rename')}
                className="h-8 min-w-0 flex-1 rounded-md border-0 bg-transparent px-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onChange={(event) => {
                  const name = event.target.value
                  setDrawings((current) =>
                    current.map((drawing) => (drawing.id === active.id ? { ...drawing, name } : drawing)),
                  )
                }}
                onBlur={(event) => {
                  const name = event.target.value.trim() || t('draw.untitled')
                  void putDrawing({ ...active, name, updatedAt: Date.now() }).then(reload)
                }}
              />
              {active.trashedAt ? (
                <span className="text-[11px] text-muted-foreground">{t('draw.readOnly')}</span>
              ) : null}
              <DrawingMenu
                drawing={active}
                folders={folders}
                onStar={async () => {
                  await putDrawing({ ...active, starred: !active.starred })
                  await reload()
                }}
                onDuplicate={async () => {
                  const copy = await duplicateDrawing(active.id)
                  await reload()
                  if (copy) openDrawing(copy)
                }}
                onMove={async (folderId) => {
                  await putDrawing({ ...active, folderId, updatedAt: Date.now() })
                  await reload()
                }}
                onExport={() => void exportCurrent(active)}
                onTrash={() => setConfirm({ kind: 'trash-drawing', drawing: active })}
                onRestore={async () => {
                  await restoreDrawing(active.id, folders)
                  await reload()
                }}
                onDeleteForever={() => setConfirm({ kind: 'delete-drawing', drawing: active })}
              />
            </div>
            <Suspense
              fallback={
                <div className="grid h-full place-items-center text-xs text-muted-foreground">
                  {t('nav.loading')}
                </div>
              }
            >
              <DrawCanvas
                key={active.id}
                drawingId={active.id}
                readOnly={active.trashedAt != null}
                openLibrary={openLibrary}
                onOpenDrawings={closeDrawing}
                onOpenTab={() => void openDrawPage(active.id)}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 flex-1 text-sm font-semibold">{heading}</h2>
              {view === 'home' ? (
                <Button type="button" variant="ghost" size="xs" className="min-h-8" onClick={() => setView('all')}>
                  {t('draw.viewAll')}
                </Button>
              ) : null}
              <Button type="button" variant="outline" size="xs" className="min-h-8" onClick={() => fileRef.current?.click()}>
                <UploadIcon />
                {t('draw.import')}
              </Button>
              <Button type="button" variant="outline" size="xs" className="min-h-8" onClick={() => void exportListed()}>
                <DownloadIcon />
                {t('draw.export')}
              </Button>
              {view === 'trash' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="min-h-8"
                  disabled={listed.length === 0}
                  onClick={() => setConfirm({ kind: 'empty-trash' })}
                >
                  <Trash2Icon />
                  {t('draw.emptyTrashAction')}
                </Button>
              ) : (
                <Button type="button" size="xs" className="min-h-8" onClick={() => setNameDialog({ kind: 'drawing' })}>
                  <PlusIcon />
                  {t('draw.new')}
                </Button>
              )}
            </div>
            {notice ? <p className="pt-2 text-xs text-muted-foreground">{notice}</p> : null}
            <div className="min-h-0 flex-1 overflow-y-auto pt-3">
              {listed.length === 0 ? (
                <EmptyState
                  icon={StarIcon}
                  title={
                    query
                      ? t('draw.noMatches')
                      : view === 'trash'
                        ? t('draw.emptyTrash')
                        : view === 'home' || view === 'all'
                          ? t('draw.empty')
                          : t('draw.emptyFolder')
                  }
                />
              ) : view === 'trash' ? (
                <div className="flex flex-col gap-1">
                  {listed.map((drawing) => (
                    <div key={drawing.id} className="flex items-center gap-1">
                      <DrawingRow drawing={drawing} onOpen={openDrawing} />
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => void restoreDrawing(drawing.id, folders).then(reload)}
                      >
                        {t('draw.restore')}
                      </Button>
                    </div>
                  ))}
                  {folders
                    .filter((folder) => folder.trashedAt != null)
                    .map((folder) => (
                      <div key={folder.id} className="flex min-h-10 items-center justify-between gap-2 rounded-md px-2 text-[13px]">
                        <span className="truncate">{folder.name}</span>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => void restoreFolder(folder.id, folders).then(reload)}
                        >
                          {t('draw.restore')}
                        </Button>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="one-panel-draw-grid">
                  {listed.map((drawing) => (
                    <PreviewCard
                      key={drawing.id}
                      drawing={drawing}
                      folders={folders}
                      onOpen={openDrawing}
                      actions={
                        <DrawingMenu
                          drawing={drawing}
                          folders={folders}
                          onStar={async () => {
                            await putDrawing({ ...drawing, starred: !drawing.starred })
                            await reload()
                          }}
                          onDuplicate={async () => {
                            const copy = await duplicateDrawing(drawing.id)
                            await reload()
                            if (copy) openDrawing(copy)
                          }}
                          onMove={async (folderId) => {
                            await putDrawing({ ...drawing, folderId, updatedAt: Date.now() })
                            await reload()
                          }}
                          onExport={() => void exportCurrent(drawing)}
                          onTrash={() => setConfirm({ kind: 'trash-drawing', drawing })}
                          onRestore={async () => {
                            await restoreDrawing(drawing.id, folders)
                            await reload()
                          }}
                          onDeleteForever={() => setConfirm({ kind: 'delete-drawing', drawing })}
                        />
                      }
                    />
                  ))}
                </div>
              )}
            </div>
            {dragging ? (
              <div className="pointer-events-none absolute inset-0 grid place-items-center bg-background/70 text-sm font-medium">
                {t('draw.drop')}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <NameDialog
        key={nameDialog ? `${nameDialog.kind}:${nameInitial}` : 'closed'}
        open={nameDialog != null}
        title={
          nameDialog?.kind === 'rename-drawing' || nameDialog?.kind === 'rename-folder'
            ? t('draw.renameTitle')
            : nameDialog?.kind === 'folder'
              ? t('draw.createFolderTitle')
              : t('draw.createTitle')
        }
        initialValue={nameInitial}
        confirmLabel={
          nameDialog?.kind === 'drawing' || nameDialog?.kind === 'folder' ? t('draw.create') : t('common.done')
        }
        onOpenChange={(open) => {
          if (!open) setNameDialog(null)
        }}
        onConfirm={(name) => {
          if (!nameDialog) return
          if (nameDialog.kind === 'drawing') void createDrawing(name)
          else if (nameDialog.kind === 'folder') void createFolder(name)
          else if (nameDialog.kind === 'rename-drawing') {
            void putDrawing({ ...nameDialog.drawing, name, updatedAt: Date.now() }).then(reload)
          } else {
            void putFolder({ ...nameDialog.folder, name, updatedAt: Date.now() }).then(reload)
          }
        }}
      />
      <ConfirmDialog
        open={confirm != null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={
          confirm?.kind === 'trash-folder'
            ? t('draw.deleteFolderTitle', { name: confirm.folder.name })
            : confirm?.kind === 'delete-drawing'
              ? t('draw.deleteForeverTitle', { name: confirm.drawing.name })
              : confirm?.kind === 'empty-trash'
                ? t('draw.emptyTrashTitle')
                : t('draw.deleteTitle', { name: confirm?.drawing.name ?? '' })
        }
        description={
          confirm?.kind === 'trash-folder'
            ? t('draw.deleteFolderDescription')
            : confirm?.kind === 'delete-drawing' || confirm?.kind === 'empty-trash'
              ? t(confirm.kind === 'empty-trash' ? 'draw.emptyTrashDescription' : 'draw.deleteForeverDescription')
              : t('draw.deleteDescription')
        }
        destructive
        onConfirm={() => void onConfirm()}
      />
    </ToolPage>
  )
}

function DrawingMenu({
  drawing,
  folders,
  onStar,
  onDuplicate,
  onMove,
  onExport,
  onTrash,
  onRestore,
  onDeleteForever,
}: {
  drawing: DrawDrawing
  folders: DrawFolder[]
  onStar: () => void
  onDuplicate: () => void
  onMove: (folderId: string | null) => void
  onExport: () => void
  onTrash: () => void
  onRestore: () => void
  onDeleteForever: () => void
}) {
  const { t } = useTranslation()
  const liveFolders = folders.filter((folder) => folder.trashedAt == null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-xs" className="bg-background/90" aria-label={t('draw.options')}>
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {drawing.trashedAt ? (
          <>
            <DropdownMenuItem onSelect={onRestore}>{t('draw.restore')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onDeleteForever}>{t('draw.deleteForever')}</DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem onSelect={onStar}>
              <StarIcon />
              {drawing.starred ? t('draw.unstar') : t('draw.star')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDuplicate}>{t('draw.duplicate')}</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>{t('draw.moveTo')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => onMove(null)}>{t('draw.root')}</DropdownMenuItem>
                {liveFolders.map((folder) => (
                  <DropdownMenuItem key={folder.id} onSelect={() => onMove(folder.id)}>
                    {folder.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem onSelect={onExport}>
              <DownloadIcon />
              {t('draw.exportOne')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onTrash}>
              <Trash2Icon />
              {t('draw.delete')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
