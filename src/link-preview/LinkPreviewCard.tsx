import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  Maximize2Icon,
  Minimize2Icon,
  MinusIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  PinIcon,
  PinOffIcon,
  RotateCwIcon,
  SmartphoneIcon,
  Loader2Icon,
  TabletIcon,
  XIcon,
} from 'lucide-react'

import type { LinkPageFetchResult } from '@/core/link-preview/pageFetch'
import { parseLinkMetadata } from '@/core/link-preview/metadata'
import {
  getDomain,
  getLinkSafetyNotes,
  isMixedContent,
  isSameSitePreviewUrl,
  shouldUseHostFrame,
} from '@/core/link-preview/url'
import { sendMessage } from '@/core/messaging'
import {
  DEVICE_SIZES,
  FRAME_READY_TYPE,
  FRAME_URL_TYPE,
  FRAME_WATCH_TYPE,
  LINK_PREVIEW_SOURCE,
  type CardAction,
  type CardInit,
  type CardMode,
  type CardToHostMessage,
  type DeviceMode,
  type DockMode,
  type HostFrameRect,
  type HostToCardMessage,
} from '@/core/link-preview/protocol'
import type { LinkPreviewKind } from '@/core/link-preview/types'
import { Button } from '@/shared/components/ui/button'
import { InlineMenu, MenuItem, MenuSeparator } from './InlineMenu'
import { MetadataView } from './MetadataView'

/** A framed website that never reports ready is shown as blocked after this long (slow pages can take a while). */
const READY_TIMEOUT_MS = 10000
const KIND_LABEL: Record<LinkPreviewKind, string> = {
  website: 'Website',
  image: 'Image',
  pdf: 'PDF document',
  video: 'Video',
  'local-html': 'Local HTML file',
  'local-file': 'Local file',
  unsupported: 'Unsupported content',
}

type Status =
  'loading' | 'ready' | 'blocked' | 'metadata' | 'error' | 'disabled' | 'mixed' | 'unsupported'

interface Entry {
  url: string
  kind: LinkPreviewKind
}

/** Card-to-host payloads without the shared `source` tag, which `post` adds. */
type CardMessageBody = CardToHostMessage extends infer M
  ? M extends unknown
    ? Omit<M, 'source'>
    : never
  : never

function post(message: CardMessageBody): void {
  window.parent.postMessage({ source: LINK_PREVIEW_SOURCE, ...message }, '*')
}

function parse(url: string): URL | null {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

function createFramingClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `preview-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/**
 * The compact card: a draggable header, the URL bar with the device switch, the page, and a vertical
 * side strip with the actions (open, reload, bookmark, copy, favourite, security, layout, pin, close).
 */
export function LinkPreviewCard() {
  const [init, setInit] = useState<CardInit | null>(null)
  const [stack, setStack] = useState<Entry[]>([])
  const [index, setIndex] = useState(0)
  const [device, setDevice] = useState<DeviceMode>('fit')
  const [frameUrl, setFrameUrl] = useState<string | null>(null)
  const [dock, setDock] = useState<DockMode>('floating')
  const [mode, setMode] = useState<CardMode>('compact')
  const [pinned, setPinned] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [readyKey, setReadyKey] = useState('')
  const [framingKey, setFramingKey] = useState('')
  const [forcedKey, setForcedKey] = useState('')
  const [failure, setFailure] = useState<{ key: string; status: 'blocked' | 'error' } | null>(null)
  // One recovery attempt per image: the background's copy of the bytes, or the reason it failed.
  const [imageFix, setImageFix] = useState<{
    key: string
    dataUrl: string | null
    reason: string | null
  } | null>(null)
  // The background's answer about a website: whether the browser allows framing it, and its HTML.
  const [pageCheck, setPageCheck] = useState<{ key: string; result: LinkPageFetchResult } | null>(
    null,
  )
  const [bodySize, setBodySize] = useState({ width: 0, height: 0 })
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)
  const [framingClientId] = useState(createFramingClientId)

  const current = stack[index]
  const shownUrl = frameUrl ?? current?.url ?? ''
  const key = current ? `${current.url}#${reloadKey}` : ''
  const useHostFrame = Boolean(
    current?.kind === 'website' &&
      init?.pageUrl &&
      shouldUseHostFrame(init.pageUrl, current.url),
  )
  const sameSitePreview = Boolean(
    init?.pageUrl && current?.url && isSameSitePreviewUrl(init.pageUrl, current.url),
  )

  // Static outcomes come straight from the inputs; loading/ready/blocked/error are keyed to this URL and reload.
  const derived: Status | null = (() => {
    if (!init || !current) return null
    if (init.pageUrl && isMixedContent(init.pageUrl, current.url)) return 'mixed'
    if (current.kind === 'unsupported' || current.kind === 'local-file') return 'unsupported'
    if (init.kindEnabled[current.kind] === false) return 'disabled'
    // The browser would refuse this page in a frame: show its metadata instead of waiting for a timeout.
    if (
      !useHostFrame &&
      !sameSitePreview &&
      current.kind === 'website' &&
      pageCheck?.key === key &&
      pageCheck.result.ok &&
      pageCheck.result.frameBlockReason &&
      forcedKey !== key
    )
      return 'metadata'
    return null
  })()

  // Ask the background once per website and reload: it reads the headers and HTML with site access.
  const framingRequired = current?.kind === 'website' && !useHostFrame && !sameSitePreview
  const websiteUrl = current?.kind === 'website' ? current.url : ''
  const framingReady = !framingRequired || framingKey === key || useHostFrame
  useEffect(() => {
    if (!framingRequired || !key) return
    let cancelled = false
    void sendMessage<boolean>({
      type: 'LINK_PREVIEW_FRAMING_SET',
      allowed: true,
      clientId: framingClientId,
      url: websiteUrl,
    }).then(() => {
      if (!cancelled) setFramingKey(key)
    })
    return () => {
      cancelled = true
      void sendMessage<boolean>({
        type: 'LINK_PREVIEW_FRAMING_SET',
        allowed: false,
        clientId: framingClientId,
        url: websiteUrl,
      })
    }
  }, [framingClientId, framingRequired, key, websiteUrl])

  const websiteKey =
    framingReady && current?.kind === 'website' && !useHostFrame && !sameSitePreview ? key : ''
  useEffect(() => {
    if (!websiteKey) return
    let cancelled = false
    void sendMessage<LinkPageFetchResult>({
      type: 'LINK_PREVIEW_FETCH_PAGE',
      url: websiteUrl,
    }).then((result) => {
      if (!cancelled && result) setPageCheck({ key: websiteKey, result })
    })
    return () => {
      cancelled = true
    }
  }, [websiteKey, websiteUrl])

  // The metadata for the metadata view, parsed once per answer.
  const metadata = useMemo(() => {
    if (!pageCheck || pageCheck.key !== key || !pageCheck.result.ok || !websiteUrl) return null
    return {
      page: parseLinkMetadata(pageCheck.result.html, websiteUrl),
      reason: pageCheck.result.frameBlockReason ?? '',
    }
  }, [pageCheck, key, websiteUrl])
  // A late ready beats an earlier timeout, and "Show page anyway" counts as ready.
  const status: Status =
    derived ??
    (readyKey === key || forcedKey === key
      ? 'ready'
      : failure?.key === key
        ? failure.status
        : 'loading')
  const timerActive =
    derived === null &&
    Boolean(current) &&
    framingReady &&
    !useHostFrame &&
    (current?.kind === 'website' || current?.kind === 'local-html') &&
    readyKey !== key

  // Handshake: announce readiness, then accept the one init and pin updates from the host page.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return
      const data = event.data as HostToCardMessage | undefined
      if (!data || data.source !== LINK_PREVIEW_SOURCE) return
      if (data.type === 'init') {
        setInit(data.payload)
        setStack([{ url: data.payload.url, kind: data.payload.kind }])
        setIndex(0)
        setMode(data.payload.mode)
        setPinned(data.payload.pinned)
        setDock(data.payload.dock)
      } else if (data.type === 'pinned') {
        setPinned(data.pinned)
      } else if (data.type === 'mode') {
        setMode(data.mode)
      }
    }
    window.addEventListener('message', onMessage)
    post({ type: 'ready' })
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // The simulator's dark tokens live under `.dark`.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', init?.theme === 'dark')
  }, [init?.theme])

  // Escape closes the preview from anywhere in the card.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') post({ type: 'close' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The current frame's key, kept in a ref so the ready listener is never re-attached mid-load.
  const keyRef = useRef(key)
  useLayoutEffect(() => {
    keyRef.current = key
  }, [key])

  // A framed website reports itself ready from its own content script. The listener stays attached for
  // the card's whole life: a cached reload can finish before a per-key listener would be re-registered,
  // which used to drop the ready message and show the page as "did not load".
  useEffect(() => {
    const onFrame = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; url?: unknown; reloadKey?: number } | undefined
      if (data?.source !== LINK_PREVIEW_SOURCE) return
      if (event.source === window.parent) {
        if (data.type === 'host-frame-ready') {
          setReadyKey(keyRef.current)
        }
        if (data.type === 'host-frame-url' && typeof data.url === 'string') {
          setFrameUrl(data.url)
        }
        return
      }
      if (event.source !== frameRef.current?.contentWindow) return
      if (data.type === FRAME_READY_TYPE) {
        setReadyKey(keyRef.current)
        frameRef.current?.contentWindow?.postMessage({ source: LINK_PREVIEW_SOURCE, type: FRAME_WATCH_TYPE }, '*')
      }
      if ((data.type === FRAME_READY_TYPE || data.type === FRAME_URL_TYPE) && typeof data.url === 'string') {
        setFrameUrl(data.url)
      }
    }
    window.addEventListener('message', onFrame)
    return () => window.removeEventListener('message', onFrame)
  }, [])

  useEffect(() => {
    setFrameUrl(null)
  }, [index, stack.length])

  const framingClientIdRef = useRef(framingClientId)
  const websiteUrlRef = useRef(websiteUrl)
  useLayoutEffect(() => {
    framingClientIdRef.current = framingClientId
    websiteUrlRef.current = websiteUrl
  })
  useEffect(() => {
    return () => {
      post({ type: 'host-frame-clear' })
      post({
        type: 'framing-release',
        clientId: framingClientIdRef.current,
        url: websiteUrlRef.current,
      })
    }
  }, [])

  // Measure the body so device frames scale to fit.
  useEffect(() => {
    const node = bodyRef.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      setBodySize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [mode, status])

  // A framed website that never reports ready within the timeout is shown as blocked.
  useEffect(() => {
    if (!timerActive) return
    const timer = window.setTimeout(() => setFailure({ key, status: 'blocked' }), READY_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [key, timerActive])

  // Tell the host what is now shown, for the metadata cache and optional history.
  useEffect(() => {
    if (status !== 'ready' || !current) return
    post({
      type: 'shown',
      url: current.url,
      kind: current.kind,
      title: init?.label || getDomain(current.url),
    })
  }, [status, current, init?.label])

  const go = (delta: number) => {
    const next = index + delta
    if (next < 0 || next >= stack.length) return
    setIndex(next)
    post({ type: 'navigate', url: stack[next].url })
  }

  const setCardMode = (next: CardMode) => {
    setMode(next)
    post({ type: 'mode', mode: next })
  }

  const openNewTab = () => {
    if (current) window.open(shownUrl, '_blank', 'noopener,noreferrer')
  }
  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(null), 1600)
  }
  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text)
      flash(message)
    } catch {
      flash('Copy failed')
    }
  }
  const reload = () => setReloadKey((k) => k + 1)

  // Drag the card by its header. Docked cards stay on their edge, so dragging only applies to floating ones.
  const onHeaderDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, [role="menu"]') || dock !== 'floating')
      return
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onHeaderMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!dragging.current || (event.movementX === 0 && event.movementY === 0)) return
    post({ type: 'move', dx: event.movementX, dy: event.movementY })
  }
  const onHeaderUp = (event: ReactPointerEvent<HTMLElement>) => {
    dragging.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }

  // The side strip asks the card to act; navigation and panels live here.
  const runAction = (action: CardAction) => {
    if (action === 'back') go(-1)
    else if (action === 'forward') go(1)
    else if (action === 'reload') reload()
    else if (action === 'copy-link' && current) copy(current.url, 'Link copied')
    else if (action === 'copy-title') copy(init?.label ?? '', 'Title copied')
    else if (action === 'toggle-info') setShowInfo((v) => !v)
    else if (action === 'open-here' && current) post({ type: 'open-here', url: current.url })
    else if (action === 'open-tab') openNewTab()
  }
  const runActionRef = useRef(runAction)
  useEffect(() => {
    runActionRef.current = runAction
  })
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; action?: CardAction } | undefined
      if (
        event.source !== window.parent ||
        data?.source !== LINK_PREVIEW_SOURCE ||
        data.type !== 'action' ||
        !data.action
      )
        return
      runActionRef.current(data.action)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Report navigation and panel state to the host, which passes it on to the side strip.
  useEffect(() => {
    if (!current) return
    post({
      type: 'state',
      canBack: index > 0,
      canForward: index < stack.length - 1,
      infoOpen: showInfo,
      url: shownUrl,
      label: init?.label ?? '',
    })
  }, [index, stack.length, showInfo, current, shownUrl, init?.label])

  const parsed = parse(shownUrl)
  const host = parsed ? parsed.hostname : ''
  const pageHost = init ? (parse(init.pageUrl)?.hostname ?? '') : ''
  const external = Boolean(host && pageHost && host !== pageHost)
  const secure = parsed?.protocol === 'https:'
  const notes = useMemo(
    () => (current ? getLinkSafetyNotes(current.url, init?.label ?? '') : []),
    [current, init?.label],
  )

  const frameSize = device === 'fit' ? null : DEVICE_SIZES[device]
  const scale =
    frameSize && bodySize.width && bodySize.height
      ? Math.min(
          1,
          (bodySize.width - 24) / frameSize.width,
          (bodySize.height - 24) / frameSize.height,
        )
      : 1
  const minimized = mode === 'minimized'
  const fallbackActions = current
    ? { onOpen: openNewTab, onCopy: () => copy(current.url, 'Link copied') }
    : null
  const showFrame =
    Boolean(current) &&
    framingReady &&
    (status === 'loading' ||
      status === 'ready' ||
      (status === 'blocked' && (current?.kind === 'website' || current?.kind === 'local-html')))

  const hostFrameVisible =
    useHostFrame &&
    Boolean(current) &&
    framingReady &&
    mode !== 'minimized' &&
    (status === 'loading' || status === 'ready' || (status === 'blocked' && forcedKey === key))

  useLayoutEffect(() => {
    if (!useHostFrame || !current) {
      post({ type: 'host-frame-clear' })
      return
    }
    const node = bodyRef.current
    if (!node) return
    const publish = () => {
      const rect = node.getBoundingClientRect()
      post({
        type: 'host-frame-sync',
        url: current.url,
        reloadKey,
        visible: hostFrameVisible,
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        cutout: openMenuCutout(rect),
        device,
        scale,
      })
    }
    publish()
    const observer = new ResizeObserver(() => publish())
    observer.observe(node)
    const menus = new MutationObserver(() => publish())
    menus.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      menus.disconnect()
    }
  }, [
    useHostFrame,
    current?.url,
    reloadKey,
    hostFrameVisible,
    device,
    scale,
    bodySize.width,
    bodySize.height,
    mode,
  ])

  return (
    <div className="bg-card text-card-foreground border-border flex h-dvh w-full flex-col overflow-hidden overscroll-contain rounded-2xl border shadow-2xl">
      {/* One row: the URL, the device switch and the card's actions. Drag the row's empty space to move the card. */}
      <header
        className="border-border bg-muted/50 flex h-12 shrink-0 cursor-grab touch-none items-center gap-1.5 border-b px-2.5 select-none active:cursor-grabbing"
        onPointerDown={onHeaderDown}
        onPointerMove={onHeaderMove}
        onPointerUp={onHeaderUp}
        onPointerCancel={onHeaderUp}
      >
        <>
          <div className="border-border bg-card text-muted-foreground flex min-w-0 flex-1 items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-xs">
            <LockIcon
              className={'size-3 shrink-0 ' + (secure ? 'text-success' : 'text-muted-foreground')}
            />
            <span className="truncate">{shownUrl}</span>
          </div>
          {(() => {
            const deviceOptions: { value: DeviceMode; label: string; icon: ReactNode }[] = [
              { value: 'fit', label: 'Desktop', icon: <MonitorIcon /> },
              { value: 'phone', label: 'Phone 390×844', icon: <SmartphoneIcon /> },
              { value: 'tablet', label: 'Tablet 820×1180', icon: <TabletIcon /> },
            ]
            const active =
              deviceOptions.find((option) => option.value === device) ?? deviceOptions[0]
            return (
              <InlineMenu label={`Device view: ${active.label}`} icon={active.icon} width="w-56">
                {deviceOptions.map((option) => (
                  <MenuItem
                    key={option.value}
                    icon={option.icon}
                    checked={device === option.value}
                    onSelect={() => setDevice(option.value)}
                  >
                    {option.label}
                  </MenuItem>
                ))}
              </InlineMenu>
            )
          })()}
          <span aria-hidden="true" className="bg-border mx-0.5 h-5 w-px shrink-0" />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={pinned ? 'Unpin preview' : 'Pin preview'}
            aria-pressed={pinned}
            className={pinned ? 'text-primary bg-primary/15' : undefined}
            onClick={() => post({ type: 'pin' })}
          >
            {pinned ? <PinOffIcon /> : <PinIcon />}
          </Button>
          {pinned && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Minimize preview"
              title="Minimize preview"
              onClick={() => setCardMode('minimized')}
            >
              <MinusIcon />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={mode === 'expanded' ? 'Shrink preview' : 'Enlarge preview'}
            onClick={() => setCardMode(mode === 'expanded' ? 'compact' : 'expanded')}
          >
            {mode === 'expanded' ? <Minimize2Icon /> : <Maximize2Icon />}
          </Button>
          <InlineMenu label="More options" icon={<MoreHorizontalIcon />} width="w-60">
            <MenuItem icon={<ArrowLeftIcon />} disabled={index === 0} onSelect={() => go(-1)}>
              Back
            </MenuItem>
            <MenuItem
              icon={<ArrowRightIcon />}
              disabled={index >= stack.length - 1}
              onSelect={() => go(1)}
            >
              Forward
            </MenuItem>
            <MenuItem icon={<RotateCwIcon />} onSelect={reload}>
              Reload preview
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<ExternalLinkIcon />} onSelect={openNewTab}>
              Open in new tab
            </MenuItem>
            <MenuItem
              icon={<GlobeIcon />}
              onSelect={() => current && post({ type: 'open-here', url: current.url })}
            >
              Open in current tab
            </MenuItem>
            <MenuItem
              icon={<LinkIcon />}
              onSelect={() => current && copy(current.url, 'Link copied')}
            >
              Copy link
            </MenuItem>
            <MenuItem
              icon={<CopyIcon />}
              onSelect={() => copy(init?.label ?? '', 'Title copied')}
            >
              Copy title
            </MenuItem>
          </InlineMenu>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close preview"
            onClick={() => post({ type: 'close' })}
          >
            <XIcon />
          </Button>
        </>
      </header>

      {!minimized && (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {showInfo && current && (
              <div className="border-border text-muted-foreground border-b px-3.5 py-2 text-xs leading-5">
                <div>
                  <strong className="text-foreground">Domain:</strong> {host || 'n/a'}
                </div>
                <div>
                  <strong className="text-foreground">Protocol:</strong>{' '}
                  {parsed?.protocol.replace(':', '').toUpperCase() ?? 'n/a'}
                </div>
                <div>
                  <strong className="text-foreground">Link type:</strong>{' '}
                  {external ? 'External site' : 'Same site'}
                </div>
                <div>
                  <strong className="text-foreground">Content:</strong> {KIND_LABEL[current.kind]}
                </div>
              </div>
            )}

            {notes.length > 0 && (
              <div className="border-border border-b px-3.5 py-2">
                {notes.map((note) => (
                  <p
                    key={note.id}
                    className="text-warning flex items-start gap-1.5 text-xs leading-4"
                  >
                    <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                    {note.message}
                  </p>
                ))}
              </div>
            )}

            {/* Body: the framed page, a skeleton while it loads, or a clear fallback. */}
            <div
              ref={bodyRef}
              className="bg-muted/40 relative min-h-0 flex-1 overflow-hidden overscroll-contain"
            >
              {showFrame && current && (
                <>
                  {status === 'loading' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="bg-card text-muted-foreground absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 text-sm"
                    >
                      <Loader2Icon className="text-primary size-6 motion-safe:animate-spin" />
                      <p>Loading preview…</p>
                    </div>
                  )}
                  <FrameBody
                    key={`${current.url}-${reloadKey}`}
                    entry={current}
                    frameSize={frameSize}
                    scale={scale}
                    frameRef={frameRef}
                    useHostFrame={useHostFrame}
                    hidden={status === 'blocked'}
                    onLoad={() => {
                      // Framed pages report ready from their own script; a load event alone can be an error page.
                      if (current.kind !== 'website' && current.kind !== 'local-html')
                        setReadyKey(key)
                    }}
                    imageSrc={imageFix?.key === key ? (imageFix.dataUrl ?? undefined) : undefined}
                    onError={() => {
                      if (current.kind !== 'image' || imageFix?.key === key) {
                        setFailure({ key, status: 'error' })
                        return
                      }
                      // The browser refused the image itself: try once through the background.
                      setImageFix({ key, dataUrl: null, reason: null })
                      void sendMessage<LinkPageFetchResult>({
                        type: 'LINK_PREVIEW_FETCH_PAGE',
                        url: current.url,
                      }).then((result) => {
                        if (result?.ok && result.dataUrl) {
                          setImageFix({ key, dataUrl: result.dataUrl, reason: null })
                          return
                        }
                        setImageFix({ key, dataUrl: null, reason: describeImageFailure(result) })
                        setFailure({ key, status: 'error' })
                      })
                    }}
                  />
                </>
              )}
              {current && status === 'loading' && !showFrame && (
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-card text-muted-foreground absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 text-sm"
                >
                  <Loader2Icon className="text-primary size-6 motion-safe:animate-spin" />
                  <p>Preparing preview…</p>
                </div>
              )}
              {current && status === 'metadata' && metadata && (
                <MetadataView
                  page={metadata.page}
                  reason={metadata.reason}
                  onOpen={openNewTab}
                  onCopy={() => copy(current.url, 'Link copied')}
                  onShowAnyway={() => setForcedKey(key)}
                  onRetry={reload}
                />
              )}
              {current && status === 'blocked' && fallbackActions && (
                <Fallback
                  title="This site did not load here"
                  body={
                    pageCheck?.key === key &&
                    !pageCheck.result.ok &&
                    pageCheck.result.reason === 'no-access'
                      ? 'The page did not finish loading inside the preview. It may block embedding. Turn on all-sites access in Browser Toolbox settings to see this site’s details instead, or open it in a new tab.'
                      : 'The page did not finish loading inside the preview. It may block embedding (X-Frame-Options or frame-ancestors), be slow, or need sign-in. Try again, show it anyway, or open it in a new tab.'
                  }
                  reason="No response from the page within 10 seconds"
                  url={current.url}
                  kind={current.kind}
                  {...fallbackActions}
                  onRetry={reload}
                  onShowAnyway={() => setForcedKey(key)}
                />
              )}
              {current && status === 'error' && fallbackActions && (
                <Fallback
                  title="Preview could not load"
                  body="The content failed to load. It may be unavailable, blocked, or require sign-in."
                  reason={imageFix?.key === key && imageFix.reason ? imageFix.reason : 'Load error'}
                  url={current.url}
                  kind={current.kind}
                  {...fallbackActions}
                  onRetry={reload}
                />
              )}
              {current && status === 'mixed' && fallbackActions && (
                <Fallback
                  title="Blocked: insecure link"
                  body="This HTTPS page cannot embed an HTTP link. Browsers block that mixed content."
                  reason="Mixed content (HTTP inside HTTPS)"
                  url={current.url}
                  kind={current.kind}
                  {...fallbackActions}
                />
              )}
              {current && status === 'disabled' && fallbackActions && (
                <Fallback
                  title="Preview turned off for this type"
                  body="Previews for this content type are disabled in Link Preview settings."
                  reason="Disabled in settings"
                  url={current.url}
                  kind={current.kind}
                  {...fallbackActions}
                />
              )}
              {current && status === 'unsupported' && fallbackActions && (
                <Fallback
                  title={
                    current.kind === 'local-html'
                      ? 'Local HTML needs a direct open'
                      : 'No preview for this link'
                  }
                  body={
                    current.kind === 'local-html'
                      ? 'Web pages cannot embed local files. Open the file directly instead.'
                      : 'This link does not look like a website, image, PDF or video, so there is nothing to show inline.'
                  }
                  reason={
                    current.kind === 'local-html'
                      ? 'Local files are not embeddable from web pages'
                      : 'Unsupported content type'
                  }
                  url={current.url}
                  kind={current.kind}
                  {...fallbackActions}
                />
              )}
            </div>
            {notice && (
              <p className="text-muted-foreground border-border border-t px-3 py-1 text-xs">
                {notice}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function openMenuCutout(body: DOMRect): HostFrameRect | null {
  const menus = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"]'))
  if (menus.length === 0) return null
  const boxes = menus.map((menu) => menu.getBoundingClientRect())
  const left = Math.min(...boxes.map((box) => box.left)) - body.left
  const top = Math.min(...boxes.map((box) => box.top)) - body.top
  const right = Math.max(...boxes.map((box) => box.right)) - body.left
  const bottom = Math.max(...boxes.map((box) => box.bottom)) - body.top
  return { left, top, width: right - left, height: bottom - top }
}

function FrameBody({
  entry,
  frameSize,
  scale,
  frameRef,
  useHostFrame,
  hidden,
  onLoad,
  onError,
  imageSrc,
}: {
  entry: Entry
  frameSize: { width: number; height: number } | null
  scale: number
  frameRef: RefObject<HTMLIFrameElement | null>
  useHostFrame: boolean
  hidden: boolean
  onLoad: () => void
  onError: () => void
  imageSrc?: string
}) {
  const { kind, url } = entry
  const visibility: CSSProperties = hidden ? { visibility: 'hidden', pointerEvents: 'none' } : {}
  const style: CSSProperties = frameSize
    ? {
        position: 'absolute',
        left: '50%',
        top: 12,
        width: frameSize.width,
        height: frameSize.height,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: 'top center',
        borderRadius: 24,
        border: '1px solid var(--border)',
        background: '#ffffff',
        ...visibility,
      }
    : {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        border: 0,
        background: '#ffffff',
        ...visibility,
      }

  if (kind === 'image') {
    return (
      <div className="absolute inset-0 flex items-center justify-center overflow-auto p-3">
        <img
          src={imageSrc ?? url}
          alt={url}
          referrerPolicy="no-referrer"
          className="max-h-full max-w-full rounded-xl"
          onLoad={onLoad}
          onError={onError}
        />
      </div>
    )
  }
  if (kind === 'video') {
    return (
      <div className="absolute inset-0 flex items-center justify-center p-3">
        <video
          src={url}
          controls
          preload="metadata"
          playsInline
          className="max-h-full max-w-full rounded-xl bg-black"
          onLoadedData={onLoad}
          onError={onError}
        />
      </div>
    )
  }
  if (kind === 'pdf') {
    return <iframe ref={frameRef} src={url} title="PDF preview" style={style} onLoad={onLoad} />
  }
  if (kind === 'website' && useHostFrame) {
    return <div aria-hidden="true" style={style} />
  }
  return (
    <iframe
      ref={frameRef}
      src={url}
      title={`Preview of ${url}`}
      referrerPolicy="strict-origin-when-cross-origin"
      style={style}
      onLoad={onLoad}
    />
  )
}

/** A short, specific reason an image could not be shown, from the background's answer. */
function describeImageFailure(result: LinkPageFetchResult | undefined): string {
  if (!result) return 'The extension did not answer the image request'
  if (!result.ok) {
    return result.reason === 'no-access'
      ? 'Turn on all-sites access in Browser Toolbox settings to load this image'
      : `The image request failed (${result.reason})`
  }
  if (result.status >= 400) return `The server answered HTTP ${result.status}`
  if (!/^image\//i.test(result.contentType)) {
    return `The address is not an image (${result.contentType || 'no content type'})`
  }
  return 'The image is larger than 5 MB or could not be decoded'
}

function Fallback({
  title,
  body,
  reason,
  url,
  kind,
  onOpen,
  onCopy,
  onRetry,
  onShowAnyway,
}: {
  title: string
  body: string
  reason: string
  url: string
  kind: LinkPreviewKind
  onOpen: () => void
  onCopy: () => void
  onRetry?: () => void
  onShowAnyway?: () => void
}) {
  return (
    <div className="absolute inset-0 flex flex-col gap-3 overflow-auto p-5">
      <h3 className="text-base leading-6 font-semibold tracking-tight">{title}</h3>
      <p className="text-muted-foreground text-sm leading-5">{body}</p>
      <dl className="bg-muted grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-xl p-3 text-xs">
        <dt className="text-muted-foreground">URL</dt>
        <dd className="font-mono break-all">{url}</dd>
        <dt className="text-muted-foreground">Type</dt>
        <dd>{KIND_LABEL[kind]}</dd>
        <dt className="text-muted-foreground">Reason</dt>
        <dd>{reason}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onOpen}>
          <ExternalLinkIcon /> Open in new tab
        </Button>
        <Button variant="outline" size="sm" onClick={onCopy}>
          <CopyIcon /> Copy link
        </Button>
        {onShowAnyway && (
          <Button variant="outline" size="sm" onClick={onShowAnyway}>
            <GlobeIcon /> Show page anyway
          </Button>
        )}
        {onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry}>
            <RotateCwIcon /> Try again
          </Button>
        )}
      </div>
    </div>
  )
}
