import {
  AppWindowIcon,
  CheckIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CircleDashedIcon,
  ExternalLinkIcon,
  CircleHelpIcon,
  FolderOpenIcon,
  GlobeIcon,
  Grid3x3Icon,
  GripIcon,
  ImageIcon,
  LibraryIcon,
  MicIcon,
  MicOffIcon,
  MoreVerticalIcon,
  MousePointerClickIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SaveIcon,
  SearchIcon,
  SparklesIcon,
  SquareIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { pageDrawToolbarIsMovable } from '@/core/draw/pageDrawSettings'
import { sendMessage } from '@/core/messaging'
import { formatClock } from '@/core/recorder/format'
import { countdownSecondsLeft, elapsedMs } from '@/core/recorder/session'
import type { RecorderSession } from '@/core/recorder/types'

import {
  applyToolbarIslandPosition,
  attachToolbarDrag,
  ensureOverlayToolbarMount,
  ensureRecorderHitMount,
  ensureToolbarGripMount,
  findToolbarIsland,
  readToolbarCollapsed,
  readToolbarIslandPos,
  removeRecorderHitMount,
  removeToolbarGripMount,
  restoreToolbarIslandLayout,
  writeToolbarCollapsed,
} from './overlayToolbarMount'
import { postToPageDrawHost, type RecorderOverlayCommand } from './pageDrawHost'
import { usePagePassThrough } from './usePagePassThrough'
import { usePageDrawMovableToolbar } from './usePageDrawSeeThrough'
import { useRecorderSession } from './useRecorderSession'

export type RecordingPageTool = 'pointer' | 'click' | 'trail' | 'spotlight'

function OverlayToolbarPortal({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const resolve = () => setTarget(ensureOverlayToolbarMount())
    resolve()
    const observer = new MutationObserver(resolve)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  return target ? createPortal(children, target) : null
}

function ToolbarGrip() {
  const { t } = useTranslation()
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const resolve = () => setTarget(ensureToolbarGripMount())
    resolve()
    const observer = new MutationObserver(resolve)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      removeToolbarGripMount()
    }
  }, [])

  useLayoutEffect(() => {
    const island = findToolbarIsland()
    const handle = target?.querySelector('button')
    if (!target || !island || !(handle instanceof HTMLElement)) return
    const saved = readToolbarIslandPos()
    if (saved) applyToolbarIslandPosition(island, saved)
    return attachToolbarDrag(handle, island)
  }, [target])

  if (!target) return null
  return createPortal(
    <button type="button" title={t('draw.moveToolbar')} aria-label={t('draw.moveToolbar')}>
      <GripIcon />
    </button>,
    target,
  )
}

function ToolbarIconButton({
  label,
  pressed,
  danger,
  keepCollapsed,
  buttonRef,
  badge,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  danger?: boolean
  keepCollapsed?: boolean
  buttonRef?: RefObject<HTMLButtonElement | null>
  badge?: ReactNode
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-danger={danger ? 'true' : undefined}
      data-keep-collapsed={keepCollapsed ? '' : undefined}
      onClick={onClick}
    >
      {children}
      {badge}
    </button>
  )
}

export type OverlayCanvasMenu = {
  onLoadFromFile?: () => void
  onSaveTo?: () => void
  onExportImage?: () => void
  onFindOnCanvas?: () => void
  onHelp?: () => void
  onResetCanvas?: () => void
  onToggleDottedCanvas?: () => void
  dottedCanvas?: boolean
  dottedCanvasDisabled?: boolean
}

function OverlayMoreMenu({
  canvasMenu,
  recordingMenu,
  onOpenLibrary,
  onOpenTab,
  onCloseOverlay,
}: {
  canvasMenu?: OverlayCanvasMenu
  recordingMenu?: {
    micMuted: boolean
    onToggleMic: () => void
    webcamOn: boolean
    onToggleWebcam: () => void
  }
  onOpenLibrary?: () => void
  onOpenTab?: () => void
  onCloseOverlay?: () => void
}) {
  const { t } = useTranslation()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })

  const actions: {
    id: string
    label: string
    icon: ReactNode
    run: () => void
    ruleAfter?: boolean
    pressed?: boolean
    keepOpen?: boolean
  }[] = []
  if (recordingMenu) {
    actions.push({
      id: 'mic',
      label: recordingMenu.micMuted ? t('draw.rec.micUnmute') : t('draw.rec.micMute'),
      icon: recordingMenu.micMuted ? <MicOffIcon /> : <MicIcon />,
      run: recordingMenu.onToggleMic,
      pressed: recordingMenu.micMuted,
      keepOpen: true,
    })
    actions.push({
      id: 'camera',
      label: t('draw.rec.camera'),
      icon: <VideoIcon />,
      run: recordingMenu.onToggleWebcam,
      pressed: recordingMenu.webcamOn,
      keepOpen: true,
      ruleAfter: Boolean(
        canvasMenu || onOpenLibrary || onOpenTab || onCloseOverlay,
      ),
    })
  }
  if (canvasMenu?.onLoadFromFile) {
    actions.push({
      id: 'load',
      label: t('draw.loadFromFile'),
      icon: <FolderOpenIcon />,
      run: canvasMenu.onLoadFromFile,
    })
  }
  if (canvasMenu?.onSaveTo) {
    actions.push({ id: 'save', label: t('draw.saveTo'), icon: <SaveIcon />, run: canvasMenu.onSaveTo })
  }
  if (canvasMenu?.onExportImage) {
    actions.push({
      id: 'image',
      label: t('draw.exportImage'),
      icon: <ImageIcon />,
      run: canvasMenu.onExportImage,
    })
  }
  if (canvasMenu?.onFindOnCanvas) {
    actions.push({
      id: 'find',
      label: t('draw.findOnCanvas'),
      icon: <SearchIcon />,
      run: canvasMenu.onFindOnCanvas,
    })
  }
  if (canvasMenu?.onHelp) {
    actions.push({ id: 'help', label: t('draw.help'), icon: <CircleHelpIcon />, run: canvasMenu.onHelp })
  }
  if (canvasMenu?.onToggleDottedCanvas) {
    actions.push({
      id: 'dotted',
      label: t('draw.dottedCanvas'),
      icon: canvasMenu.dottedCanvas ? <CheckIcon /> : <Grid3x3Icon />,
      run: canvasMenu.onToggleDottedCanvas,
    })
  }
  if (canvasMenu?.onResetCanvas) {
    actions.push({
      id: 'reset',
      label: t('draw.resetCanvas'),
      icon: <Trash2Icon />,
      run: canvasMenu.onResetCanvas,
      ruleAfter: Boolean(onOpenLibrary || onOpenTab || onCloseOverlay),
    })
  } else if (actions.length > 0 && (onOpenLibrary || onOpenTab || onCloseOverlay)) {
    actions[actions.length - 1]!.ruleAfter = true
  }
  if (onOpenLibrary) actions.push({ id: 'library', label: t('draw.library'), icon: <LibraryIcon />, run: onOpenLibrary })
  if (onOpenTab) actions.push({ id: 'tab', label: t('draw.openTab'), icon: <ExternalLinkIcon />, run: onOpenTab })
  if (onCloseOverlay) actions.push({ id: 'close', label: t('draw.closeOverlay'), icon: <XIcon />, run: onCloseOverlay })

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const trigger = triggerRef.current
      const menu = menuRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const width = menu?.offsetWidth ?? 200
      const height = menu?.offsetHeight ?? 168
      const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8)
      const below = rect.bottom + 6
      const top =
        below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below
      setPos({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, actions.length])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      const node = event.target
      if (!(node instanceof Node)) return
      if (triggerRef.current?.contains(node) || menuRef.current?.contains(node)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (actions.length === 0) return null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={t('nav.moreOptions')}
        aria-label={t('nav.moreOptions')}
        aria-haspopup="menu"
        aria-expanded={open}
        data-keep-collapsed=""
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          const rect = triggerRef.current?.getBoundingClientRect()
          if (rect) setPos({ top: rect.bottom + 6, left: Math.max(8, rect.right - 200) })
          setOpen((on) => !on)
        }}
      >
        <MoreVerticalIcon />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              className="one-panel-draw-overlay-menu"
              role="menu"
              style={{ top: pos.top, left: pos.left }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              {actions.map((action) => (
                <div key={action.id}>
                  <button
                    type="button"
                    role="menuitem"
                    className="one-panel-draw-overlay-menu__item"
                    aria-pressed={action.pressed}
                    data-on={action.pressed ? 'true' : undefined}
                    onClick={() => {
                      if (!action.keepOpen) setOpen(false)
                      action.run()
                    }}
                  >
                    {action.icon}
                    {action.label}
                  </button>
                  {action.ruleAfter ? <div className="one-panel-draw-overlay-menu__rule" /> : null}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

function sendOverlay(command: RecorderOverlayCommand) {
  postToPageDrawHost('recorderOverlay', { command })
}

function RecorderHitLayer({ mode }: { mode: RecordingPageTool }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const resolve = () => setTarget(ensureRecorderHitMount())
    resolve()
    const observer = new MutationObserver(resolve)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      removeRecorderHitMount()
    }
  }, [])

  useLayoutEffect(() => {
    if (!target) return
    target.dataset.cursor = mode
    const send = (phase: RecorderOverlayCommand['phase'], event: PointerEvent) => {
      event.preventDefault()
      event.stopPropagation()
      postToPageDrawHost('recorderPointer', {
        phase,
        x: event.clientX,
        y: event.clientY,
        button: event.button,
      })
      if (phase === 'down' && mode === 'click') {
        postToPageDrawHost('pageClick', { x: event.clientX, y: event.clientY })
      }
    }
    const onDown = (event: PointerEvent) => {
      send('down', event)
      try {
        target.setPointerCapture(event.pointerId)
      } catch {
        /* capture is best-effort on the hit layer */
      }
    }
    const onMove = (event: PointerEvent) => send('move', event)
    const onUp = (event: PointerEvent) => send('up', event)
    target.addEventListener('pointerdown', onDown)
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
    target.addEventListener('pointercancel', onUp)
    return () => {
      target.removeEventListener('pointerdown', onDown)
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
      target.removeEventListener('pointercancel', onUp)
    }
  }, [target, mode])

  return null
}

function RecordingControls({
  session,
  now,
  pageTool,
  onPageTool,
}: {
  session: RecorderSession | null
  now: number
  pageTool: RecordingPageTool
  onPageTool: (tool: RecordingPageTool) => void
}) {
  const { t } = useTranslation()
  const paused = session?.phase === 'paused'
  const stopping = session?.phase === 'stopping'
  const countdown = session ? countdownSecondsLeft(session, now) : 0
  const hideTransport = !session || session.phase === 'pending' || stopping || countdown > 0
  const clock =
    countdown > 0
      ? String(countdown)
      : !session || session.phase === 'pending'
        ? '…'
        : stopping
          ? t('draw.rec.saving')
          : formatClock(elapsedMs(session, now))

  const pickTool = (next: RecordingPageTool) => {
    onPageTool(pageTool === next && next !== 'pointer' ? 'pointer' : next)
  }

  return (
    <div className="one-panel-draw-toolbar-rec">
      <div className="one-panel-draw-toolbar-timer" data-keep-collapsed="" title={t('draw.rec.time')}>
        <span className="one-panel-draw-toolbar-dot" data-paused={paused || stopping ? 'true' : undefined} />
        <span aria-live="polite">{clock}</span>
      </div>
      {hideTransport ? null : (
        <>
          <ToolbarIconButton
            label={paused ? t('draw.rec.resume') : t('draw.rec.pause')}
            keepCollapsed
            onClick={() => void sendMessage({ type: paused ? 'RECORDER_RESUME' : 'RECORDER_PAUSE' })}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </ToolbarIconButton>
          <ToolbarIconButton
            label={t('draw.rec.stop')}
            danger
            keepCollapsed
            onClick={() => void sendMessage({ type: 'RECORDER_STOP' })}
          >
            <SquareIcon />
          </ToolbarIconButton>
          <ToolbarIconButton
            label={t('draw.rec.restart')}
            onClick={() => void sendMessage({ type: 'RECORDER_RESTART' })}
          >
            <RotateCcwIcon />
          </ToolbarIconButton>
          <ToolbarIconButton
            label={t('draw.rec.discard')}
            danger
            onClick={() => void sendMessage({ type: 'RECORDER_DISCARD' })}
          >
            <Trash2Icon />
          </ToolbarIconButton>
        </>
      )}
      <div className="one-panel-draw-toolbar-cursors">
        <ToolbarIconButton
          label={t('draw.rec.click')}
          pressed={pageTool === 'click'}
          onClick={() => pickTool('click')}
        >
          <CircleDashedIcon />
        </ToolbarIconButton>
        <ToolbarIconButton
          label={t('draw.rec.trail')}
          pressed={pageTool === 'trail'}
          onClick={() => pickTool('trail')}
        >
          <SearchIcon />
        </ToolbarIconButton>
        <ToolbarIconButton
          label={t('draw.rec.spotlight')}
          pressed={pageTool === 'spotlight'}
          onClick={() => pickTool('spotlight')}
        >
          <SparklesIcon />
        </ToolbarIconButton>
      </div>
    </div>
  )
}

export function OverlayToolbar({
  onClickPage,
  onOpenTab,
  onCloseOverlay,
  onOpenLibrary,
  canvasMenu,
  seeThrough = false,
  onToggleSeeThrough,
  recording = false,
  pageTool = 'pointer',
  onPageTool,
  pagePassThrough = false,
}: {
  onClickPage?: () => void
  onOpenTab?: () => void
  onCloseOverlay?: () => void
  onOpenLibrary?: () => void
  canvasMenu?: OverlayCanvasMenu
  seeThrough?: boolean
  onToggleSeeThrough?: () => void
  recording?: boolean
  pageTool?: RecordingPageTool
  onPageTool?: (tool: RecordingPageTool) => void
  pagePassThrough?: boolean
}) {
  const { t } = useTranslation()
  const { session, now } = useRecorderSession(recording)
  const recordingActive = recording
  usePagePassThrough(recordingActive && pagePassThrough)
  const [movableToolbar] = usePageDrawMovableToolbar()
  const movable = pageDrawToolbarIsMovable(recordingActive, movableToolbar)
  const [collapsed, setCollapsed] = useState(() => recordingActive && readToolbarCollapsed())
  const [webcamOn, setWebcamOn] = useState(false)

  useEffect(() => {
    if (!recordingActive) return
    sendOverlay({ op: 'cursor', mode: pageTool })
  }, [pageTool, recordingActive])

  useEffect(() => {
    if (!recordingActive) return
    return () => {
      sendOverlay({ op: 'cursor', mode: 'pointer' })
    }
  }, [recordingActive])

  useLayoutEffect(() => {
    if (movable) {
      setCollapsed(readToolbarCollapsed())
      return
    }
    setCollapsed(false)
  }, [movable])

  useLayoutEffect(() => {
    const canvas = document.querySelector('.one-panel-draw-canvas')
    if (!movable) {
      canvas?.classList.remove('one-panel-draw-canvas--toolbar-collapsed')
      restoreToolbarIslandLayout()
      return
    }
    canvas?.classList.toggle('one-panel-draw-canvas--toolbar-collapsed', collapsed)
    writeToolbarCollapsed(collapsed)
    const island = findToolbarIsland()
    if (!island) return
    const saved = readToolbarIslandPos()
    if (saved) {
      applyToolbarIslandPosition(island, saved)
      return
    }
    if (island.hasAttribute('data-one-panel-toolbar-island')) {
      const rect = island.getBoundingClientRect()
      applyToolbarIslandPosition(island, { left: rect.left, top: rect.top })
    }
  }, [collapsed, movable])

  if (
    !onClickPage &&
    !onOpenTab &&
    !onCloseOverlay &&
    !onOpenLibrary &&
    !canvasMenu &&
    !onToggleSeeThrough &&
    !recordingActive
  ) {
    return null
  }

  const showHit = recordingActive && pageTool !== 'pointer'

  return (
    <>
      {showHit ? <RecorderHitLayer mode={pageTool} /> : null}
      {movable ? <ToolbarGrip /> : null}
      <OverlayToolbarPortal>
        {recordingActive && onPageTool ? (
          <RecordingControls
            session={session}
            now={now}
            pageTool={pageTool}
            onPageTool={onPageTool}
          />
        ) : null}
        <div className="one-panel-draw-toolbar-page">
          {onToggleSeeThrough ? (
            <ToolbarIconButton
              label={seeThrough ? t('draw.coverPage') : t('draw.showWebsite')}
              pressed={seeThrough}
              onClick={onToggleSeeThrough}
            >
              {seeThrough ? <AppWindowIcon /> : <GlobeIcon />}
            </ToolbarIconButton>
          ) : null}
          {seeThrough && onClickPage && !recordingActive ? (
            <ToolbarIconButton label={t('draw.clickPage')} keepCollapsed onClick={onClickPage}>
              <MousePointerClickIcon />
            </ToolbarIconButton>
          ) : null}
          {recordingActive || (seeThrough && canvasMenu) ? (
            <OverlayMoreMenu
              canvasMenu={canvasMenu}
              recordingMenu={
                recordingActive
                  ? {
                      micMuted: Boolean(session?.micMuted),
                      onToggleMic: () =>
                        void sendMessage({
                          type: 'RECORDER_SET_MIC_MUTED',
                          muted: !session?.micMuted,
                        }),
                      webcamOn,
                      onToggleWebcam: () => {
                        setWebcamOn((on) => !on)
                        sendOverlay({ op: 'webcam' })
                      },
                    }
                  : undefined
              }
              onOpenLibrary={onOpenLibrary}
              onOpenTab={onOpenTab}
              onCloseOverlay={onCloseOverlay}
            />
          ) : null}
          {movable ? (
            <ToolbarIconButton
              label={collapsed ? t('draw.expandToolbar') : t('draw.collapseToolbar')}
              pressed={collapsed}
              keepCollapsed
              onClick={() => setCollapsed((on) => !on)}
            >
              {collapsed ? <ChevronsRightIcon /> : <ChevronsLeftIcon />}
            </ToolbarIconButton>
          ) : null}
          {onCloseOverlay ? (
            <ToolbarIconButton
              label={t('draw.closeOverlay')}
              keepCollapsed
              onClick={onCloseOverlay}
            >
              <XIcon />
            </ToolbarIconButton>
          ) : null}
        </div>
      </OverlayToolbarPortal>
    </>
  )
}
