import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Themed } from '@msim/inline/Themed'
import { PortalContainerProvider } from '@msim/components/ui/portal-container'
import { Button } from '@msim/components/ui/button'
import { Input } from '@msim/components/ui/input'
import { Switch } from '@msim/components/ui/switch'
import { Textarea } from '@msim/components/ui/textarea'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@msim/components/ui/empty'
import { ConfirmDialog } from '@msim/simulator/components/ConfirmDialog'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FilterIcon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  PanelRightCloseIcon,
  SearchIcon,
  SettingsIcon,
  StickyNoteIcon,
  XIcon,
} from 'lucide-react'

import {
  DEFAULT_TAGS,
  WEB_NOTES_SIDEBAR_MAX,
  WEB_NOTES_SIDEBAR_MIN,
  filterComments,
  relativeTime,
  selectionToolbarAllowed,
  summarizeComments,
  type WebNoteAnchor,
  type WebNoteComment,
  type WebNoteFilter,
  type WebNoteIntent,
  type WebNotePage,
  type WebNoteSettings,
} from '@/core/webNotes'
import { DEFAULT_WEB_NOTES_SETTINGS } from '@/core/webNotes/constants'
import { cn } from '@/shared/utils/cn'

import { onHostMessage, postToHost } from './bridge'
import { CommentCard } from './CommentCard'
import { copy } from './copy'
import { isPlacementRect, VIEWPORT_MARGIN } from './placement'
import { SettingsPane } from './SettingsPane'
import { useFloatingPlacement } from './useFloatingPlacement'

interface ToolbarState {
  text: string
  rect: { left: number; top: number; width: number; height: number }
  anchor: WebNoteAnchor
}

interface ComposerState extends ToolbarState {
  type: 'text' | 'location' | 'general'
}

interface Marker {
  id: string
  x: number
  y: number
}

const FILTERS: WebNoteFilter[] = ['all', 'open', 'resolved', 'pinned']

/** The host sends `toolbar: null` to dismiss; the bridge turns that into `{}`, which must never render. */
function isSelectionPayload(payload: Record<string, unknown> | null | undefined): boolean {
  const rect = payload?.rect as Record<string, unknown> | undefined
  return Boolean(
    payload &&
      typeof payload.text === 'string' &&
      rect &&
      typeof rect.left === 'number' &&
      typeof rect.top === 'number' &&
      typeof rect.width === 'number' &&
      typeof rect.height === 'number',
  )
}

function collectHitRects(
  refs: Array<RefObject<HTMLElement | null>>,
  extra: Array<{ x: number; y: number; w: number; h: number }>,
): Array<{ x: number; y: number; w: number; h: number }> {
  const rects = refs
    .map((ref) => ref.current?.getBoundingClientRect())
    .filter((rect): rect is DOMRect => Boolean(rect && (rect.width >= 1 || rect.height >= 1)))
    .map((rect) => ({ x: rect.left, y: rect.top, w: Math.max(rect.width, 24), h: Math.max(rect.height, 24) }))
  for (const node of document.querySelectorAll<HTMLElement>(
    '[data-slot="select-content"], [data-slot="alert-dialog-overlay"], [data-slot="alert-dialog-content"], [data-radix-popper-content-wrapper], [data-wn-ui="menu"]',
  )) {
    const rect = node.getBoundingClientRect()
    if (rect.width >= 1 || rect.height >= 1) {
      rects.push({ x: rect.left, y: rect.top, w: Math.max(rect.width, 24), h: Math.max(rect.height, 24) })
    }
  }
  return [...rects, ...extra]
}

export function WebNotesOverlay() {
  const [settings, setSettings] = useState<WebNoteSettings>(DEFAULT_WEB_NOTES_SETTINGS)
  const [page, setPage] = useState<WebNotePage | null>(null)
  const [comments, setComments] = useState<WebNoteComment[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [sidebar, setSidebar] = useState<'open' | 'collapsed' | 'hidden'>('collapsed')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<WebNoteFilter>('all')
  const [tagFilters, setTagFilters] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<'all' | 'comments' | 'notes'>('all')
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null)
  const [composer, setComposer] = useState<ComposerState | null>(null)
  const [draft, setDraft] = useState('')
  const [replyDraft, setReplyDraft] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [markers, setMarkers] = useState<Marker[]>([])
  const [toast, setToast] = useState<{ id: string; text: string } | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [hoverRect, setHoverRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [markerHoverId, setMarkerHoverId] = useState<string | null>(null)
  const [width, setWidth] = useState(280)
  const [unsupported, setUnsupported] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [portalNode, setPortalNode] = useState<HTMLElement | null>(null)
  const hydrated = useRef(false)
  const openIntentRef = useRef(false)
  const dragging = useRef<string | null>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLFormElement>(null)
  const composerInputRef = useRef<HTMLTextAreaElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const noteRef = useRef<HTMLElement>(null)
  const toastRef = useRef<HTMLDivElement>(null)

  const listed = useMemo(() => {
    const typed =
      typeFilter === 'all'
        ? comments
        : typeFilter === 'notes'
          ? comments.filter((item) => item.type !== 'text')
          : comments.filter((item) => item.type === 'text')
    const next = filterComments(typed, filter, query, tagFilters)
    const visible = !settings.showResolved && filter !== 'resolved' ? next.filter((item) => item.status !== 'resolved') : next
    if (filter === 'all') {
      return [...visible].sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt)
    }
    return visible
  }, [comments, filter, query, tagFilters, typeFilter, settings.showResolved])

  const summary = useMemo(() => summarizeComments(comments), [comments])
  const active = comments.find((item) => item.id === activeId && !item.isDeleted) ?? null
  const hovered =
    settings.inPageCommentsVisible && settings.hoverPreviews
      ? comments.find((item) => item.id === hoverId && !item.isDeleted)
      : null
  const activeMarker = active?.type === 'location' ? markers.find((item) => item.id === active.id) : null
  const hoveredMarker =
    markerHoverId && markerHoverId !== activeId ? markers.find((item) => item.id === markerHoverId) ?? null : null
  const markerComment = hoveredMarker ? comments.find((item) => item.id === hoveredMarker.id && !item.isDeleted) : null
  const preview = markerComment ?? hovered ?? null
  const previewAt = markerComment && hoveredMarker
    ? { left: hoveredMarker.x + 30, top: hoveredMarker.y - 4 }
    : hovered && hoverRect
      ? {
          left: hoverRect.left,
          top:
            hoverRect.top + hoverRect.height + 96 < window.innerHeight
              ? hoverRect.top + hoverRect.height + 6
              : hoverRect.top - 82,
        }
      : null

  const rightInset = sidebar === 'open' ? width + 12 : 12
  const toolbarShown = Boolean(toolbar && !composer && selectionToolbarAllowed(settings))
  const toolbarPlacement = useFloatingPlacement({
    anchor: toolbarShown && toolbar ? toolbar.rect : null,
    cardRef: toolbarRef,
    rightInset,
    gap: 8,
  })
  const composerPlacement = useFloatingPlacement({
    anchor: composer ? composer.rect : null,
    cardRef: composerRef,
    rightInset,
    gap: 8,
  })

  const publishHits = useCallback(() => {
    const extra =
      settings.inPageCommentsVisible && settings.showLocationMarkers
        ? markers.map((marker) => ({ x: marker.x - 4, y: marker.y - 4, w: 32, h: 32 }))
        : []
    postToHost('hits', undefined, collectHitRects([sidebarRef, toolbarRef, composerRef, launcherRef, noteRef, toastRef], extra))
  }, [markers, settings.inPageCommentsVisible, settings.showLocationMarkers])

  const showStatusToast = useCallback((text: string) => {
    setToast({ id: 'status', text })
    window.setTimeout(() => {
      setToast((current) => (current?.id === 'status' ? null : current))
    }, 2200)
  }, [])

  useEffect(() => {
    const applyHostState = (payload: Record<string, unknown>) => {
      if (payload.settings) setSettings(payload.settings as WebNoteSettings)
      if (payload.page) setPage(payload.page as WebNotePage)
      if (Array.isArray(payload.comments)) setComments(payload.comments as WebNoteComment[])
      if (Array.isArray(payload.markers)) setMarkers(payload.markers as Marker[])
      if (typeof payload.activeId === 'string' || payload.activeId === null) {
        setActiveId((payload.activeId as string) ?? null)
      }
      if (typeof payload.unsupported === 'boolean') setUnsupported(payload.unsupported)
      if (typeof payload.inPageCommentsVisible === 'boolean') {
        setSettings((current) => ({ ...current, inPageCommentsVisible: payload.inPageCommentsVisible as boolean }))
      }
    }

    const stop = onHostMessage((action, payload) => {
      if (action === 'state') {
        applyHostState(payload)
        if (!hydrated.current) {
          const nextSettings = (payload.settings as WebNoteSettings | undefined) ?? DEFAULT_WEB_NOTES_SETTINGS
          if (nextSettings.restoreLastFilter) {
            setFilter(nextSettings.lastFilter)
            setQuery(nextSettings.lastSearch)
          }
          if (!openIntentRef.current && nextSettings.rememberSidebar) {
            setSidebar(nextSettings.sidebarVisible === false ? 'hidden' : 'collapsed')
          }
          setWidth(Math.min(WEB_NOTES_SIDEBAR_MAX, Math.max(WEB_NOTES_SIDEBAR_MIN, nextSettings.sidebarWidth || 280)))
          hydrated.current = true
        }
        return
      }
      if (action === 'ping') {
        postToHost('ready')
        return
      }
      if (action === 'markers' && Array.isArray((payload as { markers?: Marker[] }).markers)) {
        setMarkers((payload as { markers: Marker[] }).markers)
        return
      }
      if (action === 'toolbar') {
        const next = isSelectionPayload(payload) ? (payload as unknown as ToolbarState) : null
        setToolbar(next)
        if (next) setComposer(null)
        return
      }
      if (action === 'compose') {
        setToolbar(null)
        setComposer(isSelectionPayload(payload) ? (payload as unknown as ComposerState) : null)
        setDraft('')
        return
      }
      if (action === 'anchor') {
        const rect = (payload as { rect?: unknown }).rect
        if (!isPlacementRect(rect)) return
        setToolbar((current) => (current ? { ...current, rect } : current))
        setComposer((current) => (current ? { ...current, rect } : current))
        return
      }
      if (action === 'select') {
        if (typeof payload.id === 'string') {
          openIntentRef.current = true
          setSettingsOpen(false)
          setComposer(null)
          setActiveId(payload.id)
          setSidebar('open')
        } else {
          setActiveId(null)
        }
        return
      }
      if (action === 'saved') {
        setActiveId(null)
        setHoverId(null)
        return
      }
      if (action === 'hover') {
        setHoverId(typeof payload.id === 'string' ? payload.id : null)
        if (typeof payload.left === 'number' && typeof payload.top === 'number') {
          setHoverRect({
            left: payload.left,
            top: payload.top,
            width: typeof payload.width === 'number' ? payload.width : 0,
            height: typeof payload.height === 'number' ? payload.height : 0,
          })
        } else {
          setHoverRect(null)
        }
        return
      }
      if (action === 'toast' && payload.text === 'quota') {
        setToast({ id: 'quota', text: copy.quota })
        return
      }
      if (action === 'intent') {
        const intent = payload.intent as WebNoteIntent
        applyHostState(payload)
        if (intent === 'view' || intent === 'open' || intent === 'settings') {
          openIntentRef.current = true
          setSettingsOpen(intent === 'settings')
          setComposer(null)
          setSidebar('open')
        }
        if (intent === 'toggle') {
          const visible = Boolean(payload.inPageCommentsVisible)
          setActiveId(null)
          setHoverId(null)
          setSidebar(visible ? 'collapsed' : 'hidden')
          showStatusToast(visible ? copy.toggledOn : copy.toggledOff)
        }
        if (intent === 'collapse') setSidebar('collapsed')
        if (intent === 'close') setSidebar('hidden')
        return
      }
      if (action === 'cancel') {
        setComposer(null)
        setToolbar(null)
        postToHost('hits', undefined, [])
      }
    })
    postToHost('ready')
    const retry = window.setInterval(() => {
      if (hydrated.current) {
        window.clearInterval(retry)
        return
      }
      postToHost('ready')
    }, 80)
    return () => {
      window.clearInterval(retry)
      stop()
    }
  }, [showStatusToast])

  useEffect(() => {
    postToHost('composer', { open: Boolean(composer) })
    if (!composer) return
    const frame = window.requestAnimationFrame(() => {
      composerInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [composer])

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      postToHost('pointer', { x: event.clientX, y: event.clientY })
    }
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      const target = event.target as Element | null
      if (target?.closest('[data-wn-ui], [data-slot], [data-radix-popper-content-wrapper]')) return
      event.preventDefault()
      event.stopPropagation()
      setToolbar(null)
      setComposer(null)
      setHoverId(null)
      postToHost('hits', undefined, [])
      postToHost('blank', { x: event.clientX, y: event.clientY })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown, true)
    }
  }, [])

  useEffect(() => {
    if (!menuId) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target?.closest('[data-wn-ui="menu"], button[aria-label="More options"]')) return
      setMenuId(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuId(null)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuId])

  useEffect(() => {
    publishHits()
    const raf = window.requestAnimationFrame(() => publishHits())
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => publishHits()) : null
    for (const ref of [sidebarRef, toolbarRef, composerRef, launcherRef, noteRef, toastRef]) {
      if (ref.current) observer?.observe(ref.current)
    }
    return () => {
      window.cancelAnimationFrame(raf)
      observer?.disconnect()
    }
  }, [
    publishHits,
    sidebar,
    toolbar,
    composer,
    toolbarPlacement,
    composerPlacement,
    settingsOpen,
    searchOpen,
    width,
    activeId,
    hoverId,
    menuId,
    expandedId,
    editId,
    toast,
    pendingDeleteId,
    comments.length,
  ])

  useEffect(() => {
    const onSync = () => publishHits()
    window.addEventListener('load', onSync)
    window.addEventListener('resize', onSync)
    return () => {
      window.removeEventListener('load', onSync)
      window.removeEventListener('resize', onSync)
    }
  }, [publishHits])

  useEffect(() => {
    if (!hydrated.current) return
    postToHost('settings', {
      sidebarVisible: sidebar !== 'hidden',
      sidebarCollapsed: sidebar === 'collapsed',
    })
    if (sidebar !== 'open') postToHost('navigate', { id: null })
  }, [sidebar])

  useEffect(() => {
    if (!hydrated.current || settings.inPageCommentsVisible) return
    setSidebar('hidden')
    setActiveId(null)
    setHoverId(null)
    setMarkerHoverId(null)
    setToolbar(null)
    setComposer(null)
    postToHost('navigate', { id: null })
    postToHost('hits', undefined, [])
  }, [settings.inPageCommentsVisible])

  const selectComment = (id: string) => {
    setActiveId(id)
    postToHost('navigate', { id })
  }

  const step = (direction: -1 | 1) => {
    if (listed.length === 0) return
    const index = listed.findIndex((item) => item.id === activeId)
    const next = listed[(index + direction + listed.length) % listed.length]
    if (next) selectComment(next.id)
  }

  const submitComposer = () => {
    if (!composer || !draft.trim()) return
    postToHost('save', {
      type: composer.type,
      content: draft.trim(),
      selectedText: composer.text,
      anchor: composer.anchor,
    })
    setComposer(null)
    setToolbar(null)
    setDraft('')
    postToHost('composer', { open: false })
    postToHost('hits', undefined, [])
    openIntentRef.current = true
    setActiveId(null)
    setSettingsOpen(false)
    setSidebar('collapsed')
  }

  const mutate = (commentId: string, op: string, extra?: Record<string, unknown>) => {
    postToHost('mutate', { commentId, pageId: comments.find((item) => item.id === commentId)?.pageId, op, ...extra })
  }

  const confirmDelete = (id: string) => {
    if (settings.confirmDelete) {
      setPendingDeleteId(id)
      return
    }
    mutate(id, 'delete')
    setToast({ id, text: copy.deleted })
    window.setTimeout(() => setToast((current) => (current?.id === id ? null : current)), 8000)
  }

  const locationNotes = comments.filter((item) => item.type === 'location' && !item.isDeleted)
  const toolbarStyle = toolbarPlacement
    ? {
        left: toolbarPlacement.left,
        top: toolbarPlacement.top,
        display: toolbarPlacement.side === 'docked' ? ('none' as const) : undefined,
      }
    : { left: 0, top: 0, visibility: 'hidden' as const }
  const composerStyle = {
    left: composerPlacement?.left ?? 0,
    top: composerPlacement?.top ?? 0,
    maxHeight: `calc(100vh - ${VIEWPORT_MARGIN * 2}px)`,
    maxWidth: `calc(100vw - ${VIEWPORT_MARGIN * 2}px)`,
    overflowY: 'auto' as const,
    visibility: composerPlacement ? ('visible' as const) : ('hidden' as const),
  }
  const pageCommentsVisible = settings.enabled && settings.inPageCommentsVisible
  const showLauncher = sidebar !== 'open' && pageCommentsVisible && settings.floatingSidebarEnabled
  const showSidebar = sidebar === 'open' && pageCommentsVisible

  const chrome = (
    <>
      {unsupported ? (
        <div
          ref={toastRef}
          className="bg-foreground text-background fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2.5 text-sm shadow-md"
          data-wn-ui="toast"
          role="status"
        >
          {copy.unsupported}
        </div>
      ) : null}

      {toolbar && !composer && selectionToolbarAllowed(settings) ? (
        <div
          ref={toolbarRef}
          className="border-border/70 bg-card fixed z-50 flex items-center gap-1 rounded-xl border p-1 shadow-md"
          data-wn-ui="toolbar"
          role="toolbar"
          aria-label="Selection actions"
          style={toolbarStyle}
        >
          {settings.textCommentsEnabled ? (
            <Button
              type="button"
              size="sm"
              title={copy.comment}
              aria-label={copy.comment}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                setComposer({ ...toolbar, type: 'text' })
                setToolbar(null)
              }}
            >
              <MessageSquarePlusIcon />
              {copy.comment}
            </Button>
          ) : null}
          {settings.locationNotesEnabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              title={copy.note}
              aria-label={copy.note}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                setComposer({ ...toolbar, type: 'location' })
                setToolbar(null)
              }}
            >
              <StickyNoteIcon />
              {copy.note}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="plain"
            size="sm"
            title={copy.title}
            aria-label={copy.title}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              openIntentRef.current = true
              setSettingsOpen(false)
              setSidebar('open')
              setToolbar(null)
            }}
          >
            <MessageSquareIcon />
            {summary.total > 0 ? summary.total : null}
          </Button>
        </div>
      ) : null}

      {composer ? (
        <form
          ref={composerRef}
          className="border-border/70 bg-card fixed z-50 flex w-[290px] flex-col gap-2 rounded-xl border p-3 shadow-md"
          data-wn-ui="composer"
          style={composerStyle}
          onSubmit={(event) => {
            event.preventDefault()
            submitComposer()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setComposer(null)
              setToolbar(null)
              postToHost('composer', { open: false })
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submitComposer()
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm">{composer.type === 'location' ? copy.newNote : copy.newComment}</strong>
            <span className="text-muted-foreground text-[0.6875rem]">{copy.draft}</span>
          </div>
          {composerPlacement?.side === 'docked' ? (
            <p className="text-muted-foreground text-[0.6875rem]" data-wn-ui="composer-status">
              {copy.anchorOffscreen}
            </p>
          ) : null}
          {composer.text ? (
            <blockquote className="border-primary/30 bg-primary/5 text-muted-foreground rounded-md border-l-2 px-2 py-1 text-xs">
              “{composer.text}”
            </blockquote>
          ) : null}
          <Textarea
            ref={composerInputRef}
            rows={3}
            className="bg-background scrollbar-thin max-h-36 min-h-16 resize-none overflow-y-auto text-xs"
            value={draft}
            placeholder={composer.type === 'location' ? copy.writeNote : copy.write}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setComposer(null)
                setToolbar(null)
                postToHost('composer', { open: false })
              }}
            >
              {copy.cancel}
            </Button>
            <Button type="submit" size="sm" disabled={!draft.trim()}>
              {composer.type === 'location' ? copy.addNote : copy.add}
            </Button>
          </div>
        </form>
      ) : null}

      {settings.showLocationMarkers && settings.inPageCommentsVisible
        ? markers.map((marker) => {
            const index = locationNotes.findIndex((item) => item.id === marker.id)
            return (
              <button
                key={marker.id}
                type="button"
                data-wn-ui="marker"
                className={cn(
                  'wn-marker bg-primary text-primary-foreground rounded-full border-2 border-white text-[11px] font-medium shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none',
                  activeId === marker.id && 'ring-primary ring-2 ring-offset-2',
                )}
                style={{ left: marker.x, top: marker.y }}
                aria-label={`Open location note ${index + 1}`}
                onMouseEnter={() => setMarkerHoverId(marker.id)}
                onMouseLeave={() => setMarkerHoverId((current) => (current === marker.id ? null : current))}
                onMouseDown={(event) => {
                  setMarkerHoverId(null)
                  event.preventDefault()
                  dragging.current = marker.id
                  const startX = event.clientX
                  const startY = event.clientY
                  const origin = { ...marker }
                  const move = (next: MouseEvent) => {
                    setMarkers((current) =>
                      current.map((item) =>
                        item.id === marker.id
                          ? { ...item, x: origin.x + next.clientX - startX, y: origin.y + next.clientY - startY }
                          : item,
                      ),
                    )
                  }
                  const up = (next: MouseEvent) => {
                    document.removeEventListener('mousemove', move)
                    document.removeEventListener('mouseup', up)
                    dragging.current = null
                    const dx = next.clientX - startX
                    const dy = next.clientY - startY
                    if (Math.hypot(dx, dy) < 4) {
                      selectComment(marker.id)
                      setSidebar('open')
                      setExpandedId(marker.id)
                      return
                    }
                    mutate(marker.id, 'move-anchor', {
                      viewportX: origin.x + dx,
                      viewportY: origin.y + dy,
                    })
                  }
                  document.addEventListener('mousemove', move)
                  document.addEventListener('mouseup', up)
                }}
              >
                {settings.markerStyle === 'dot' ? '' : index + 1}
              </button>
            )
          })
        : null}

      {active && activeMarker && sidebar !== 'open' ? (
        <article
          ref={noteRef}
          className="border-border/70 bg-card fixed z-50 w-[260px] rounded-xl border p-3 shadow-md"
          data-wn-ui="note"
          style={{ left: Math.min(window.innerWidth - 320, activeMarker.x + 28), top: Math.max(8, activeMarker.y - 8) }}
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm">{active.author.name}</strong>
            <Button type="button" variant="plain" size="icon-sm" className="rounded-full" aria-label={copy.close} onClick={() => setActiveId(null)}>
              <XIcon />
            </Button>
          </div>
          <p className="mt-1 text-[0.8125rem] leading-relaxed">{active.content}</p>
        </article>
      ) : null}

      {preview && previewAt && sidebar !== 'open' && !composer ? (
        <article
          className="border-border/70 bg-card pointer-events-none fixed z-50 w-max max-w-[240px] min-w-[140px] rounded-lg border px-2.5 py-2 shadow-md"
          data-wn-ui="hover-preview"
          role="tooltip"
          style={{
            left: Math.min(window.innerWidth - 252, Math.max(8, previewAt.left)),
            top: Math.min(window.innerHeight - 96, Math.max(8, previewAt.top)),
          }}
        >
          <p className="line-clamp-4 text-[0.8125rem] leading-snug break-words whitespace-pre-wrap">{preview.content}</p>
          <p className="text-muted-foreground mt-1 truncate text-[0.6875rem]">
            {preview.author.name} · {relativeTime(preview.createdAt)}
          </p>
        </article>
      ) : null}

      {showLauncher ? (
        <Button
          ref={launcherRef}
          type="button"
          className="fixed right-4 bottom-6 z-40 rounded-full shadow-md"
          data-wn-ui="launcher"
          aria-label={`Reopen Page Comments sidebar (${summary.total} comments)`}
          onClick={() => {
            openIntentRef.current = true
            setSidebar('open')
          }}
        >
          <MessageSquareIcon />
          {settings.showCommentCount && summary.total > 0 ? <span>{summary.total}</span> : null}
        </Button>
      ) : null}

      {showSidebar ? (
        <aside
          ref={sidebarRef}
          className="wn-sidebar border-border/70 bg-background text-foreground rounded-xl border shadow-xl transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none"
          data-wn-ui="sidebar"
          aria-label={copy.title}
          style={{ width }}
          onWheel={(event) => event.stopPropagation()}
        >
          <div className="wn-sheet-handle bg-border" aria-hidden />
          <div
            className="wn-resize"
            onMouseDown={(event) => {
              const start = event.clientX
              const origin = width
              let value = origin
              const move = (next: MouseEvent) => {
                value = Math.min(WEB_NOTES_SIDEBAR_MAX, Math.max(WEB_NOTES_SIDEBAR_MIN, origin + (start - next.clientX)))
                setWidth(value)
              }
              const up = () => {
                document.removeEventListener('mousemove', move)
                document.removeEventListener('mouseup', up)
                postToHost('settings', { sidebarWidth: value })
              }
              document.addEventListener('mousemove', move)
              document.addEventListener('mouseup', up)
            }}
          />
          <header className="border-border/60 bg-card/80 flex shrink-0 items-center gap-2.5 border-b px-3 py-2.5 backdrop-blur">
            <div className="min-w-0 flex-1" title={page?.title}>
              <h2 className="truncate text-sm leading-tight font-semibold tracking-tight">{copy.title}</h2>
              <p className="text-muted-foreground truncate text-[0.6875rem] leading-tight">
                {summary.total} on this page
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                variant={searchOpen ? 'twoTone' : 'plain'}
                size="icon-sm"
                className="rounded-full"
                aria-label={copy.search}
                title={copy.search}
                onClick={() => setSearchOpen((value) => !value)}
              >
                <SearchIcon />
              </Button>
              <Button
                type="button"
                variant={tagFilters.length > 0 || typeFilter !== 'all' ? 'twoTone' : 'plain'}
                size="icon-sm"
                className="rounded-full"
                aria-label={copy.filter}
                title={copy.filter}
                onClick={() => setSearchOpen(true)}
              >
                <FilterIcon />
              </Button>
              <Button
                type="button"
                variant={settingsOpen ? 'twoTone' : 'plain'}
                size="icon-sm"
                className="rounded-full"
                aria-label={copy.settings}
                title={copy.settings}
                onClick={() => setSettingsOpen((value) => !value)}
              >
                <SettingsIcon />
              </Button>
              <Button
                type="button"
                variant="plain"
                size="icon-sm"
                className="rounded-full"
                aria-label={copy.collapse}
                title={copy.collapse}
                onClick={() => setSidebar('collapsed')}
              >
                <PanelRightCloseIcon />
              </Button>
              <Button
                type="button"
                variant="plain"
                size="icon-sm"
                className="rounded-full"
                aria-label={copy.close}
                title={copy.close}
                onClick={() => setSidebar('hidden')}
              >
                <XIcon />
              </Button>
            </div>
          </header>

          {settingsOpen ? (
            <SettingsPane settings={settings} onClose={() => setSettingsOpen(false)} />
          ) : (
            <>
              <div className="border-border/60 flex shrink-0 gap-1 border-b px-2 py-1.5" role="tablist" aria-label="Comment filters">
                {FILTERS.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={filter === item}
                    variant={filter === item ? 'twoTone' : 'plain'}
                    size="sm"
                    className="h-7 flex-1 px-1.5 text-[0.6875rem]"
                    onClick={() => {
                      setFilter(item)
                      postToHost('settings', { lastFilter: item })
                    }}
                  >
                    {copy[item]}
                    <span className="text-[0.625rem] opacity-80">
                      {item === 'all'
                        ? summary.total
                        : item === 'open'
                          ? summary.open
                          : item === 'resolved'
                            ? summary.resolved
                            : summary.pinned}
                    </span>
                  </Button>
                ))}
              </div>

              <div className="border-border/60 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                <label className="flex items-center gap-2">
                  <Switch
                    id="wn-comments-visible"
                    size="sm"
                    checked={settings.inPageCommentsVisible}
                    onCheckedChange={(inPageCommentsVisible) => postToHost('settings', { inPageCommentsVisible })}
                  />
                  <span className="text-xs">{settings.inPageCommentsVisible ? copy.commentsOn : copy.commentsOff}</span>
                </label>
                <div className="text-muted-foreground flex items-center gap-1 text-[0.6875rem]">
                  <span>{summary.open} open</span>
                  <span>·</span>
                  <span>{summary.resolved} resolved</span>
                </div>
                {listed.length > 1 ? (
                  <div className="flex items-center gap-0.5" role="group" aria-label="Comment navigation">
                    <Button type="button" variant="plain" size="icon-sm" className="size-6 rounded-full" aria-label={copy.previous} onClick={() => step(-1)}>
                      <ChevronLeftIcon />
                    </Button>
                    <span className="text-foreground min-w-8 text-center text-[0.6875rem] tabular-nums">
                      {activeId ? `${listed.findIndex((item) => item.id === activeId) + 1} of ${listed.length}` : `${listed.length}`}
                    </span>
                    <Button type="button" variant="plain" size="icon-sm" className="size-6 rounded-full" aria-label={copy.next} onClick={() => step(1)}>
                      <ChevronRightIcon />
                    </Button>
                  </div>
                ) : null}
              </div>

              {searchOpen ? (
                <div className="border-border/60 space-y-2 border-b px-3 py-2">
                  <div className="relative">
                    <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                    <Input
                      className="bg-card h-9 rounded-[8px] pr-8 pl-8 text-xs"
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value)
                        postToHost('settings', { lastSearch: event.target.value })
                      }}
                      placeholder="Search comments..."
                      aria-label={copy.search}
                    />
                    {query ? (
                      <Button
                        type="button"
                        variant="plain"
                        size="icon-sm"
                        className="absolute top-1/2 right-1 size-6 -translate-y-1/2 rounded-full"
                        aria-label="Clear search"
                        onClick={() => setQuery('')}
                      >
                        <XIcon />
                      </Button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-muted-foreground text-[0.6875rem] font-medium">Type:</span>
                    {(['all', 'comments', 'notes'] as const).map((item) => (
                      <Button
                        key={item}
                        type="button"
                        variant={typeFilter === item ? 'twoTone' : 'plain'}
                        size="sm"
                        className="h-6 rounded-full px-2 text-[0.6875rem]"
                        onClick={() => setTypeFilter(item)}
                      >
                        {copy[item]}
                      </Button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-muted-foreground text-[0.6875rem] font-medium">Tags:</span>
                    {DEFAULT_TAGS.map((tag) => (
                      <Button
                        key={tag}
                        type="button"
                        variant={tagFilters.includes(tag) ? 'twoTone' : 'plain'}
                        size="sm"
                        className="h-6 rounded-full px-2 text-[0.6875rem]"
                        onClick={() =>
                          setTagFilters((current) =>
                            current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
                          )
                        }
                      >
                        {tag}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="wn-list scrollbar-thin space-y-2 p-3">
                {listed.length === 0 ? (
                  <Empty className="border-primary/30 bg-primary/5 max-h-72 rounded-xl border border-dashed">
                    <EmptyHeader>
                      <EmptyMedia variant="icon" className="bg-primary/10 text-primary rounded-full">
                        <MessageSquareIcon />
                      </EmptyMedia>
                      <EmptyTitle className="text-base font-semibold">{copy.empty}</EmptyTitle>
                      <EmptyDescription className="text-xs">Select text on the page and add a comment.</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : null}
                {listed.map((comment) => (
                  <CommentCard
                    key={comment.id}
                    comment={comment}
                    settings={settings}
                    active={activeId === comment.id}
                    hovered={hoverId === comment.id}
                    menuOpen={menuId === comment.id}
                    editing={editId === comment.id}
                    editDraft={editDraft}
                    expanded={expandedId === comment.id}
                    replyDraft={replyDraft}
                    onSelect={() => selectComment(comment.id)}
                    onToggleMenu={() => setMenuId((current) => (current === comment.id ? null : comment.id))}
                    onStartEdit={() => {
                      setEditId(comment.id)
                      setEditDraft(comment.content)
                      setMenuId(null)
                    }}
                    onEditDraft={setEditDraft}
                    onSaveEdit={() => {
                      mutate(comment.id, 'edit', { content: editDraft.trim() })
                      setEditId(null)
                    }}
                    onCancelEdit={() => setEditId(null)}
                    onMutate={(op, extra) => {
                      mutate(comment.id, op, extra)
                      if (op === 'pin' || op === 'unpin' || op === 'color') setMenuId(null)
                    }}
                    onDelete={() => {
                      setMenuId(null)
                      confirmDelete(comment.id)
                    }}
                    onReattach={() => {
                      postToHost('reattach', { commentId: comment.id })
                      setMenuId(null)
                    }}
                    onReplyDraft={setReplyDraft}
                    onReply={() => {
                      if (!replyDraft.trim()) return
                      mutate(comment.id, 'reply', { content: replyDraft.trim() })
                      setReplyDraft('')
                    }}
                    onToggleExpand={() => {
                      setExpandedId((current) => (current === comment.id ? null : comment.id))
                      if (expandedId === comment.id) setReplyDraft('')
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </aside>
      ) : null}

      {toast ? (
        <div
          ref={toastRef}
          className="bg-foreground text-background fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2.5 text-sm shadow-md"
          data-wn-ui="toast"
          role="status"
        >
          {toast.text}
          {toast.id !== 'quota' && toast.id !== 'status' ? (
            <Button type="button" variant="ghost" size="sm" className="text-background h-7 px-2" onClick={() => mutate(toast.id, 'undo-delete')}>
              {copy.undo}
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete this comment?"
        description="You can undo from the toast for a few seconds after deleting."
        confirmLabel={copy.delete}
        onConfirm={() => {
          if (!pendingDeleteId) return
          mutate(pendingDeleteId, 'delete')
          setToast({ id: pendingDeleteId, text: copy.deleted })
          window.setTimeout(() => setToast((current) => (current?.id === pendingDeleteId ? null : current)), 8000)
          setPendingDeleteId(null)
        }}
        onCancel={() => setPendingDeleteId(null)}
      />
    </>
  )

  return (
    <Themed theme="system" className="h-full bg-transparent">
      <div
        className="wn text-foreground h-full bg-transparent font-sans text-[13px] antialiased"
        ref={setPortalNode}
      >
        {portalNode ? <PortalContainerProvider container={portalNode}>{chrome}</PortalContainerProvider> : chrome}
      </div>
    </Themed>
  )
}
