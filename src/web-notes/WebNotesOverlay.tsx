import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  FilterIcon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  MoreHorizontalIcon,
  PanelRightCloseIcon,
  PencilIcon,
  PinIcon,
  RefreshCwIcon,
  ReplyIcon,
  SearchIcon,
  SettingsIcon,
  StickyNoteIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'

import {
  DEFAULT_TAGS,
  HIGHLIGHT_COLORS,
  WEB_NOTES_SIDEBAR_MAX,
  WEB_NOTES_SIDEBAR_MIN,
  filterComments,
  relativeTime,
  summarizeComments,
  type WebNoteAnchor,
  type WebNoteComment,
  type WebNoteFilter,
  type WebNoteIntent,
  type WebNotePage,
  type WebNoteSettings,
} from '@/core/webNotes'
import { DEFAULT_WEB_NOTES_SETTINGS } from '@/core/webNotes/constants'

import { onHostMessage, postToHost } from './bridge'
import { copy } from './copy'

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
  const [width, setWidth] = useState(280)
  const [unsupported, setUnsupported] = useState(false)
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
    if (!settings.showResolved && filter !== 'resolved') return next.filter((item) => item.status !== 'resolved')
    return next
  }, [comments, filter, query, tagFilters, typeFilter, settings.showResolved])

  const summary = useMemo(() => summarizeComments(comments), [comments])
  const active = comments.find((item) => item.id === activeId && !item.isDeleted) ?? null
  const hovered =
    settings.inPageCommentsVisible && settings.hoverPreviews
      ? comments.find((item) => item.id === hoverId && !item.isDeleted)
      : null
  const activeMarker = active?.type === 'location' ? markers.find((item) => item.id === active.id) : null

  const publishHits = useCallback(() => {
    const rects = [sidebarRef, toolbarRef, composerRef, launcherRef, noteRef, toastRef]
      .map((ref) => ref.current?.getBoundingClientRect())
      .filter((rect): rect is DOMRect => Boolean(rect && (rect.width >= 1 || rect.height >= 1)))
      .map((rect) => ({ x: rect.left, y: rect.top, w: Math.max(rect.width, 24), h: Math.max(rect.height, 24) }))
    if (settings.inPageCommentsVisible && settings.showLocationMarkers) {
      for (const marker of markers) rects.push({ x: marker.x - 4, y: marker.y - 4, w: 32, h: 32 })
    }
    postToHost('hits', undefined, rects)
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
        const next = (payload as unknown as ToolbarState | null) ?? null
        setToolbar(next)
        if (next) {
          setComposer(null)
        }
        return
      }
      if (action === 'compose') {
        setToolbar(null)
        setComposer(payload as unknown as ComposerState)
        setDraft('')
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
        setComposer(null)
        setToolbar(null)
        setActiveId(null)
        setHoverId(null)
        setDraft('')
        setSidebar('collapsed')
        postToHost('hits', undefined, [])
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
        if (intent === 'close') {
          setSidebar('hidden')
        }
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
      if (target?.closest('[data-wn-ui]')) return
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
    const onWindowClick = () => setMenuId(null)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuId(null)
    }
    window.addEventListener('click', onWindowClick)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('click', onWindowClick)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuId])

  useEffect(() => {
    publishHits()
    const raf = window.requestAnimationFrame(() => publishHits())
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => publishHits())
        : null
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
    settingsOpen,
    searchOpen,
    width,
    activeId,
    hoverId,
    menuId,
    expandedId,
    editId,
    toast,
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
    if (sidebar !== 'open') {
      setActiveId(null)
      postToHost('navigate', { id: null })
    }
  }, [sidebar])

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

  const onDelete = (id: string) => {
    if (settings.confirmDelete && !window.confirm('Delete this comment?')) return
    mutate(id, 'delete')
    setToast({ id, text: copy.deleted })
    window.setTimeout(() => setToast((current) => (current?.id === id ? null : current)), 8000)
  }

  const locationNotes = comments.filter((item) => item.type === 'location' && !item.isDeleted)
  const rightInset = sidebar === 'open' ? width + 12 : 12
  const toolbarStyle = toolbar
    ? {
        left: Math.max(8, Math.min(window.innerWidth - rightInset - 220, toolbar.rect.left)),
        top:
          toolbar.rect.top >= 48
            ? toolbar.rect.top - 42
            : Math.min(window.innerHeight - 48, toolbar.rect.top + toolbar.rect.height + 8),
      }
    : undefined
  const composerStyle = composer
    ? {
        left: Math.max(8, Math.min(window.innerWidth - rightInset - 308, composer.rect.left)),
        top: Math.max(8, Math.min(window.innerHeight - 230, composer.rect.top + composer.rect.height + 8)),
      }
    : undefined
  const showLauncher = sidebar !== 'open' && settings.inPageCommentsVisible
  const showSidebar = sidebar === 'open'

  return (
    <div className="wn" style={{ height: '100%' }}>
      {unsupported ? (
        <div ref={toastRef} className="wn-toast" data-wn-ui="toast" role="status">
          {copy.unsupported}
        </div>
      ) : null}

      {toolbar && !composer ? (
        <div
          ref={toolbarRef}
          className="wn-toolbar"
          data-wn-ui="toolbar"
          role="toolbar"
          aria-label="Selection actions"
          style={toolbarStyle}
        >
          {settings.textCommentsEnabled ? (
            <button
              type="button"
              className="primary"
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
              <MessageSquarePlusIcon size={15} />
              <span>{copy.comment}</span>
            </button>
          ) : null}
          {settings.locationNotesEnabled ? (
            <button
              type="button"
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
              <StickyNoteIcon size={14} />
              <span>{copy.note}</span>
            </button>
          ) : null}
          <button
            type="button"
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
            <MessageSquareIcon size={14} />
            {summary.total > 0 ? <span>{summary.total}</span> : null}
          </button>
        </div>
      ) : null}

      {composer ? (
        <form
          ref={composerRef}
          className="wn-composer"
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
          <div className="wn-row">
            <strong>{composer.type === 'location' ? copy.newNote : copy.newComment}</strong>
            <span className="wn-meta">{copy.draft}</span>
          </div>
          {composer.text ? <blockquote className="wn-quote">“{composer.text}”</blockquote> : null}
          <textarea
            ref={composerInputRef}
            rows={3}
            value={draft}
            placeholder={composer.type === 'location' ? copy.writeNote : copy.write}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="wn-actions">
            <button
              type="button"
              className="wn-btn"
              onClick={() => {
                setComposer(null)
                setToolbar(null)
                postToHost('composer', { open: false })
              }}
            >
              {copy.cancel}
            </button>
            <button type="submit" className="wn-btn primary" disabled={!draft.trim()}>
              {composer.type === 'location' ? copy.addNote : copy.add}
            </button>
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
                className={`wn-marker${activeId === marker.id ? ' is-active' : ''}`}
                style={{ left: marker.x, top: marker.y }}
                aria-label={`Open location note ${index + 1}`}
                onMouseDown={(event) => {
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
          className="wn-note"
          data-wn-ui="note"
          style={{ left: Math.min(window.innerWidth - 320, activeMarker.x + 28), top: Math.max(8, activeMarker.y - 8) }}
        >
          <div className="wn-row">
            <strong>{active.author.name}</strong>
            <button type="button" className="wn-icon-btn" aria-label={copy.close} onClick={() => setActiveId(null)}>
              <XIcon size={14} />
            </button>
          </div>
          <p className="wn-body">{active.content}</p>
        </article>
      ) : null}

      {hovered && sidebar !== 'open' ? (
        <article
          className="wn-note wn-preview"
          style={{
            left: Math.min(
              window.innerWidth - 280,
              Math.max(8, (hoverRect?.left ?? 24) + (hoverRect?.width ?? 0) + 12),
            ),
            top: Math.min(window.innerHeight - 140, Math.max(8, hoverRect?.top ?? 24)),
          }}
        >
          <div className="wn-row">
            <strong>{hovered.author.name}</strong>
            <span className="wn-meta">{relativeTime(hovered.createdAt)}</span>
          </div>
          {hovered.selectedText ? <blockquote className="wn-quote">“{hovered.selectedText}”</blockquote> : null}
          <p className="wn-body">{hovered.content}</p>
        </article>
      ) : null}

      {showLauncher ? (
        <button
          ref={launcherRef}
          type="button"
          className="wn-launcher"
          data-wn-ui="launcher"
          aria-label={`Reopen Page Comments sidebar (${summary.total} comments)`}
          onClick={() => {
            openIntentRef.current = true
            setSidebar('open')
          }}
        >
          <MessageSquareIcon size={18} />
          {settings.showCommentCount ? <span>{summary.total}</span> : null}
        </button>
      ) : null}

      {showSidebar ? (
        <aside
          ref={sidebarRef}
          className="wn-sidebar"
          data-wn-ui="sidebar"
          aria-label={copy.title}
          style={{ width }}
          onWheel={(event) => event.stopPropagation()}
        >
          <div className="wn-sheet-handle" aria-hidden />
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
          <header className="wn-header">
            <div className="wn-brand" title={page?.title}>
              <span className="wn-logo" aria-hidden>
                <MessageSquareIcon size={15} />
              </span>
              <h2 className="wn-title">{copy.title}</h2>
              <span className="wn-count">{summary.total}</span>
            </div>
            <div className="wn-header-actions">
              <button
                type="button"
                className={`wn-icon-btn${searchOpen ? ' is-active' : ''}`}
                aria-label={copy.search}
                title={copy.search}
                onClick={() => setSearchOpen((value) => !value)}
              >
                <SearchIcon size={16} />
              </button>
              <button
                type="button"
                className={`wn-icon-btn${tagFilters.length > 0 || typeFilter !== 'all' ? ' is-active' : ''}`}
                aria-label={copy.filter}
                title={copy.filter}
                onClick={() => setSearchOpen(true)}
              >
                <FilterIcon size={16} />
              </button>
              <button
                type="button"
                className={`wn-icon-btn${settingsOpen ? ' is-active' : ''}`}
                aria-label={copy.settings}
                title={copy.settings}
                onClick={() => setSettingsOpen((value) => !value)}
              >
                <SettingsIcon size={16} />
              </button>
              <button
                type="button"
                className="wn-icon-btn"
                aria-label={copy.collapse}
                title={copy.collapse}
                onClick={() => setSidebar('collapsed')}
              >
                <PanelRightCloseIcon size={16} />
              </button>
              <button
                type="button"
                className="wn-icon-btn"
                aria-label={copy.close}
                title={copy.close}
                onClick={() => {
                  setSidebar('hidden')
                }}
              >
                <XIcon size={16} />
              </button>
            </div>
          </header>

          {settingsOpen ? (
            <SettingsPane settings={settings} onClose={() => setSettingsOpen(false)} />
          ) : (
            <>
              <div className="wn-tabs" role="tablist" aria-label="Comment filters">
                {FILTERS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={filter === item}
                    className="wn-tab"
                    onClick={() => {
                      setFilter(item)
                      postToHost('settings', { lastFilter: item })
                    }}
                  >
                    {copy[item]}
                    <span>
                      {item === 'all'
                        ? summary.total
                        : item === 'open'
                          ? summary.open
                          : item === 'resolved'
                            ? summary.resolved
                            : summary.pinned}
                    </span>
                  </button>
                ))}
              </div>

              <div className="wn-subbar">
                <button
                  type="button"
                  className={`wn-chip wn-page-toggle${settings.inPageCommentsVisible ? ' is-on' : ''}`}
                  aria-pressed={settings.inPageCommentsVisible}
                  title={settings.inPageCommentsVisible ? copy.commentsOn : copy.commentsOff}
                  onClick={() =>
                    postToHost('settings', { inPageCommentsVisible: !settings.inPageCommentsVisible })
                  }
                >
                  {settings.inPageCommentsVisible ? <EyeIcon size={13} aria-hidden /> : <EyeOffIcon size={13} aria-hidden />}
                  <span>{settings.inPageCommentsVisible ? copy.commentsOn : copy.commentsOff}</span>
                </button>
                <div className="wn-subbar-counts">
                  <span>{summary.open} open</span>
                  <span className="wn-subbar-dot">·</span>
                  <span>{summary.resolved} resolved</span>
                  {summary.notes > 0 ? (
                    <>
                      <span className="wn-subbar-dot">·</span>
                      <span>{summary.notes} notes</span>
                    </>
                  ) : null}
                </div>
                {listed.length > 1 ? (
                  <div className="wn-stepper" role="group" aria-label="Comment navigation">
                    <button
                      type="button"
                      className="wn-step-btn"
                      aria-label={copy.previous}
                      title={copy.previous}
                      onClick={() => step(-1)}
                    >
                      <ChevronLeftIcon size={13} />
                    </button>
                    <span className="wn-step-label">
                      {activeId
                        ? `${listed.findIndex((item) => item.id === activeId) + 1} of ${listed.length}`
                        : `${listed.length}`}
                    </span>
                    <button
                      type="button"
                      className="wn-step-btn"
                      aria-label={copy.next}
                      title={copy.next}
                      onClick={() => step(1)}
                    >
                      <ChevronRightIcon size={13} />
                    </button>
                  </div>
                ) : null}
              </div>

              {searchOpen ? (
                <div className="wn-search">
                  <div className="wn-search-input-wrap">
                    <SearchIcon size={15} className="wn-search-icon" />
                    <input
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value)
                        postToHost('settings', { lastSearch: event.target.value })
                      }}
                      placeholder="Search comments..."
                      aria-label={copy.search}
                    />
                    {query ? (
                      <button
                        type="button"
                        className="wn-search-clear"
                        aria-label="Clear search"
                        onClick={() => setQuery('')}
                      >
                        <XIcon size={13} />
                      </button>
                    ) : null}
                  </div>
                  <div className="wn-chips">
                    <span className="wn-chips-label">Type:</span>
                    {(['all', 'comments', 'notes'] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`wn-chip${typeFilter === item ? ' is-on' : ''}`}
                        onClick={() => setTypeFilter(item)}
                      >
                        {copy[item]}
                      </button>
                    ))}
                  </div>
                  <div className="wn-chips">
                    <span className="wn-chips-label">Tags:</span>
                    {DEFAULT_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className={`wn-chip${tagFilters.includes(tag) ? ' is-on' : ''}`}
                        onClick={() =>
                          setTagFilters((current) =>
                            current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
                          )
                        }
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="wn-list">
                {listed.length === 0 ? <p className="wn-empty">{copy.empty}</p> : null}
                {listed.map((comment) => (
                  <article
                    key={comment.id}
                    className={`wn-card${activeId === comment.id ? ' is-active' : ''}${hoverId === comment.id ? ' is-hover' : ''}${comment.status === 'resolved' ? ' is-resolved' : ''}${settings.cardDensity === 'comfortable' ? ' is-roomy' : ''}`}
                    onClick={() => selectComment(comment.id)}
                  >
                    <header className="wn-card-head">
                      <div className="wn-brand">
                        {settings.showAuthorAvatar ? <span className="wn-avatar">{comment.author.initials}</span> : null}
                        <strong>{comment.author.name}</strong>
                        {comment.isPinned ? <PinIcon size={14} color="#185ABD" /> : null}
                      </div>
                      <div className="wn-brand">
                        <span className="wn-meta">{relativeTime(comment.createdAt)}</span>
                        <button
                          type="button"
                          className="wn-icon-btn"
                          aria-label="More options"
                          title="More options"
                          onClick={(event) => {
                            event.stopPropagation()
                            setMenuId((current) => (current === comment.id ? null : comment.id))
                          }}
                        >
                          <MoreHorizontalIcon size={16} />
                        </button>
                      </div>
                    </header>

                    {comment.selectedText ? <blockquote className="wn-quote">“{comment.selectedText}”</blockquote> : null}

                    {editId === comment.id ? (
                      <div className="wn-edit-form" onClick={(event) => event.stopPropagation()}>
                        <textarea
                          rows={3}
                          value={editDraft}
                          autoFocus
                          onChange={(event) => setEditDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') setEditId(null)
                            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && editDraft.trim()) {
                              mutate(comment.id, 'edit', { content: editDraft.trim() })
                              setEditId(null)
                            }
                          }}
                        />
                        <div className="wn-actions">
                          <button type="button" className="wn-btn" onClick={() => setEditId(null)}>
                            {copy.cancel}
                          </button>
                          <button
                            type="button"
                            className="wn-btn primary"
                            disabled={!editDraft.trim()}
                            onClick={() => {
                              mutate(comment.id, 'edit', { content: editDraft.trim() })
                              setEditId(null)
                            }}
                          >
                            {copy.save}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="wn-body">{comment.content}</p>
                    )}

                    {comment.needsReattach ? <p className="wn-meta">{copy.needsReattach}</p> : null}

                    {comment.tags.length > 0 ? (
                      <div className="wn-card-tags">
                        {comment.tags.map((tag) => (
                          <span key={tag} className="wn-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {menuId === comment.id ? (
                      <div
                        className="wn-menu-popover"
                        onClick={(event) => event.stopPropagation()}
                        role="menu"
                        aria-label="Comment options"
                      >
                        <button
                          type="button"
                          className="wn-menu-item"
                          onClick={() => {
                            setEditId(comment.id)
                            setEditDraft(comment.content)
                            setMenuId(null)
                          }}
                        >
                          <PencilIcon size={14} />
                          <span>{copy.edit}</span>
                        </button>
                        <button
                          type="button"
                          className="wn-menu-item"
                          onClick={() => {
                            mutate(comment.id, comment.isPinned ? 'unpin' : 'pin')
                            setMenuId(null)
                          }}
                        >
                          <PinIcon size={14} />
                          <span>{comment.isPinned ? copy.unpin : copy.pin}</span>
                        </button>
                        <button
                          type="button"
                          className="wn-menu-item"
                          onClick={() => {
                            void navigator.clipboard.writeText(comment.content)
                            setMenuId(null)
                          }}
                        >
                          <CopyIcon size={14} />
                          <span>{copy.copy}</span>
                        </button>
                        {comment.needsReattach ? (
                          <button
                            type="button"
                            className="wn-menu-item"
                            onClick={() => {
                              postToHost('reattach', { commentId: comment.id })
                              setMenuId(null)
                            }}
                          >
                            <RefreshCwIcon size={14} />
                            <span>{copy.reattach}</span>
                          </button>
                        ) : null}

                        <div className="wn-menu-divider" />
                        <div className="wn-menu-section-label">Highlight Color</div>
                        <div className="wn-color-row">
                          {HIGHLIGHT_COLORS.map((color) => (
                            <button
                              key={color.id}
                              type="button"
                              className={`wn-color-btn${comment.color === color.value ? ' is-active' : ''}`}
                              style={{ background: color.value }}
                              title={color.label}
                              aria-label={`Highlight color ${color.label}`}
                              onClick={() => {
                                mutate(comment.id, 'color', { color: color.value })
                                setMenuId(null)
                              }}
                            />
                          ))}
                        </div>

                        <div className="wn-menu-divider" />
                        <div className="wn-menu-section-label">Tags</div>
                        <div className="wn-tag-pills">
                          {DEFAULT_TAGS.map((tag) => {
                            const isSelected = comment.tags.includes(tag)
                            return (
                              <button
                                key={tag}
                                type="button"
                                className={`wn-tag-pill${isSelected ? ' is-active' : ''}`}
                                onClick={() => {
                                  const tags = isSelected
                                    ? comment.tags.filter((item) => item !== tag)
                                    : [...comment.tags, tag]
                                  mutate(comment.id, 'tags', { tags })
                                }}
                              >
                                {tag}
                              </button>
                            )
                          })}
                        </div>

                        <div className="wn-menu-divider" />
                        <button
                          type="button"
                          className="wn-menu-item is-danger"
                          onClick={() => {
                            setMenuId(null)
                            onDelete(comment.id)
                          }}
                        >
                          <Trash2Icon size={14} />
                          <span>{copy.delete}</span>
                        </button>
                      </div>
                    ) : null}

                    {expandedId === comment.id ? (
                      <div className="wn-replies" onClick={(event) => event.stopPropagation()}>
                        {comment.replies.map((reply) => (
                          <div key={reply.id} className="wn-reply-item">
                            <div className="wn-row">
                              <div className="wn-brand">
                                <span className="wn-avatar wn-avatar-sm">{reply.author.initials}</span>
                                <strong>{reply.author.name}</strong>
                              </div>
                              <span className="wn-meta">{relativeTime(reply.createdAt)}</span>
                            </div>
                            <p className="wn-body">{reply.content}</p>
                          </div>
                        ))}
                        <form
                          className="wn-reply-form"
                          onSubmit={(event) => {
                            event.preventDefault()
                            if (!replyDraft.trim()) return
                            mutate(comment.id, 'reply', { content: replyDraft.trim() })
                            setReplyDraft('')
                          }}
                        >
                          <textarea
                            rows={2}
                            value={replyDraft}
                            onChange={(event) => setReplyDraft(event.target.value)}
                            placeholder={copy.reply}
                            onKeyDown={(event) => {
                              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && replyDraft.trim()) {
                                event.preventDefault()
                                mutate(comment.id, 'reply', { content: replyDraft.trim() })
                                setReplyDraft('')
                              }
                            }}
                          />
                          <div className="wn-reply-actions">
                            <span className="wn-reply-hint">Ctrl+Enter</span>
                            <div className="wn-actions">
                              <button
                                type="button"
                                className="wn-btn"
                                onClick={() => {
                                  setReplyDraft('')
                                  setExpandedId(null)
                                }}
                              >
                                {copy.cancel}
                              </button>
                              <button type="submit" className="wn-btn primary" disabled={!replyDraft.trim()}>
                                {copy.reply}
                              </button>
                            </div>
                          </div>
                        </form>
                      </div>
                    ) : null}

                    <footer className="wn-card-foot">
                      <button
                        type="button"
                        className="wn-text-btn"
                        onClick={(event) => {
                          event.stopPropagation()
                          setExpandedId((current) => (current === comment.id ? null : comment.id))
                        }}
                      >
                        <ReplyIcon size={14} /> {copy.reply} ({comment.replies.length})
                      </button>
                      <button
                        type="button"
                        className={`wn-text-btn${comment.status === 'resolved' ? ' is-resolved' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          mutate(comment.id, comment.status === 'resolved' ? 'reopen' : 'resolve')
                        }}
                      >
                        <CheckCircleIcon size={14} /> {comment.status === 'resolved' ? copy.reopen : copy.resolve}
                      </button>
                    </footer>
                  </article>
                ))}
              </div>
            </>
          )}
        </aside>
      ) : null}

      {toast ? (
        <div ref={toastRef} className="wn-toast" data-wn-ui="toast" role="status">
          {toast.text}{' '}
          {toast.id !== 'quota' && toast.id !== 'status' ? (
            <button
              type="button"
              className="wn-text-btn"
              style={{ color: '#fff' }}
              onClick={() => mutate(toast.id, 'undo-delete')}
            >
              {copy.undo}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function SettingsPane({
  settings,
  onClose,
}: {
  settings: WebNoteSettings
  onClose: () => void
}) {
  const patch = (partial: Partial<WebNoteSettings>) => postToHost('settings', partial)
  return (
    <div className="wn-settings">
      <div className="wn-row">
        <h2>Web Notes Settings</h2>
        <button type="button" className="wn-icon-btn" aria-label="Close settings" onClick={onClose}>
          <XIcon size={16} />
        </button>
      </div>
      <section>
        <h2>General</h2>
        <Toggle
          label="Enable Web Notes & Comments"
          checked={settings.enabled}
          onChange={(enabled) => patch({ enabled })}
        />
        <Toggle
          label="Enable text comments"
          checked={settings.textCommentsEnabled}
          onChange={(textCommentsEnabled) => patch({ textCommentsEnabled })}
        />
        <Toggle
          label="Enable location notes"
          checked={settings.locationNotesEnabled}
          onChange={(locationNotesEnabled) => patch({ locationNotesEnabled })}
        />
        <Toggle
          label="Enable selection toolbar"
          checked={settings.selectionToolbarEnabled}
          onChange={(selectionToolbarEnabled) => patch({ selectionToolbarEnabled })}
        />
        <Toggle
          label="Automatically restore comments"
          checked={settings.autoRestore}
          onChange={(autoRestore) => patch({ autoRestore })}
        />
        <Toggle
          label="Remember sidebar state"
          checked={settings.rememberSidebar}
          onChange={(rememberSidebar) => patch({ rememberSidebar })}
        />
        <label className="wn-field">
          <span>Display name</span>
          <input value={settings.authorName} onChange={(event) => patch({ authorName: event.target.value })} />
        </label>
      </section>
      <section>
        <h2>Appearance</h2>
        <label className="wn-field">
          <span>Highlight color</span>
          <select value={settings.highlightColor} onChange={(event) => patch({ highlightColor: event.target.value })}>
            {HIGHLIGHT_COLORS.map((color) => (
              <option key={color.id} value={color.value}>
                {color.label}
              </option>
            ))}
          </select>
        </label>
        <Toggle
          label="Show author avatars"
          checked={settings.showAuthorAvatar}
          onChange={(showAuthorAvatar) => patch({ showAuthorAvatar })}
        />
        <Toggle
          label="Show resolved comments"
          checked={settings.showResolved}
          onChange={(showResolved) => patch({ showResolved })}
        />
        <Toggle
          label="Hide resolved highlights"
          checked={settings.hideResolvedHighlights}
          onChange={(hideResolvedHighlights) => patch({ hideResolvedHighlights })}
        />
        <Toggle
          label="Show location markers"
          checked={settings.showLocationMarkers}
          onChange={(showLocationMarkers) => patch({ showLocationMarkers })}
        />
        <Toggle
          label="Show comments on the page"
          checked={settings.inPageCommentsVisible}
          onChange={(inPageCommentsVisible) => patch({ inPageCommentsVisible })}
        />
        <Toggle
          label="Hover comment preview"
          checked={settings.hoverPreviews}
          onChange={(hoverPreviews) => patch({ hoverPreviews })}
        />
        <label className="wn-field">
          <span>Card density</span>
          <select
            value={settings.cardDensity}
            onChange={(event) => patch({ cardDensity: event.target.value as WebNoteSettings['cardDensity'] })}
          >
            <option value="compact">Compact</option>
            <option value="comfortable">Comfortable</option>
          </select>
        </label>
      </section>
      <section>
        <h2>Behavior</h2>
        <label className="wn-field">
          <span>URL matching mode</span>
          <select
            value={settings.urlMatchingMode}
            onChange={(event) => patch({ urlMatchingMode: event.target.value as WebNoteSettings['urlMatchingMode'] })}
          >
            <option value="exact">Exact URL</option>
            <option value="normalized">Ignore tracking parameters</option>
            <option value="domain">Entire domain</option>
          </select>
        </label>
        <Toggle
          label="Confirm before deleting"
          checked={settings.confirmDelete}
          onChange={(confirmDelete) => patch({ confirmDelete })}
        />
        <Toggle
          label="Automatically scroll to comment"
          checked={settings.autoScroll}
          onChange={(autoScroll) => patch({ autoScroll })}
        />
        <Toggle
          label="Highlight active comment"
          checked={settings.highlightActive}
          onChange={(highlightActive) => patch({ highlightActive })}
        />
      </section>
      <section>
        <h2>Shortcuts</h2>
        <Toggle
          label="Enable keyboard shortcuts"
          checked={settings.keyboardShortcutsEnabled}
          onChange={(keyboardShortcutsEnabled) => patch({ keyboardShortcutsEnabled })}
        />
        <p className="wn-meta">{copy.shortcutComment}</p>
        <p className="wn-meta">{copy.shortcutNote}</p>
        <p className="wn-meta">{copy.shortcutToggle}</p>
      </section>
      <section>
        <h2>Privacy</h2>
        <p className="wn-meta">{copy.localOnly}</p>
        <Toggle
          label="Disable on Incognito pages"
          checked={settings.disableOnIncognito}
          onChange={(disableOnIncognito) => patch({ disableOnIncognito })}
        />
        <label className="wn-field wn-stack">
          <span>Excluded websites</span>
          <textarea
            rows={4}
            value={settings.excludedDomains.join('\n')}
            onChange={(event) =>
              patch({
                excludedDomains: event.target.value
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      </section>
      <section>
        <h2>Storage</h2>
        <p className="wn-meta">
          Comments are stored per page in Chrome local storage. Import, export, and cleanup live in the Web Notes panel.
        </p>
      </section>
    </div>
  )
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="wn-field">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}
