import {
  AppWindowIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ExternalLinkIcon,
  FocusIcon,
  GlobeIcon,
  Grid3x3Icon,
  GripIcon,
  LibraryIcon,
  MicIcon,
  MicOffIcon,
  MoreHorizontalIcon,
  MousePointer2Icon,
  MousePointerClickIcon,
  PauseIcon,
  PlayIcon,
  SplineIcon,
  SquareIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { pageDrawToolbarIsMovable } from '@/core/draw/pageDrawSettings'
import { sendMessage } from '@/core/messaging'
import { formatClock } from '@/core/recorder/format'
import { countdownSecondsLeft, elapsedMs } from '@/core/recorder/session'
import type { RecorderSession } from '@/core/recorder/types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'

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
import { usePageDrawMovableToolbar } from './usePageDrawSeeThrough'
import { useRecorderSession } from './useRecorderSession'

export type RecordingPageTool = 'pointer' | 'blur' | 'spotlight' | 'click' | 'trail'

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
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  danger?: boolean
  keepCollapsed?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-danger={danger ? 'true' : undefined}
      data-keep-collapsed={keepCollapsed ? '' : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function OverlayMoreMenu({
  onOpenLibrary,
  onOpenTab,
  onClickPage,
  onCloseOverlay,
}: {
  onOpenLibrary?: () => void
  onOpenTab?: () => void
  onClickPage?: () => void
  onCloseOverlay?: () => void
}) {
  const { t } = useTranslation()
  if (!onOpenLibrary && !onOpenTab && !onClickPage && !onCloseOverlay) return null

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={t('nav.moreOptions')}
          aria-label={t('nav.moreOptions')}
          data-keep-collapsed=""
        >
          <MoreHorizontalIcon />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="one-panel-draw-overlay-menu z-[2000] min-w-[12rem]"
      >
        {onOpenLibrary ? (
          <DropdownMenuItem onSelect={onOpenLibrary}>
            <LibraryIcon className="size-4" />
            {t('draw.library')}
          </DropdownMenuItem>
        ) : null}
        {onOpenLibrary && (onOpenTab || onClickPage || onCloseOverlay) ? <DropdownMenuSeparator /> : null}
        {onOpenTab ? (
          <DropdownMenuItem onSelect={onOpenTab}>
            <ExternalLinkIcon className="size-4" />
            {t('draw.openTab')}
          </DropdownMenuItem>
        ) : null}
        {onClickPage ? (
          <DropdownMenuItem onSelect={onClickPage}>
            <MousePointerClickIcon className="size-4" />
            {t('draw.clickPage')}
          </DropdownMenuItem>
        ) : null}
        {onCloseOverlay ? (
          <DropdownMenuItem onSelect={onCloseOverlay}>
            <XIcon className="size-4" />
            {t('draw.closeOverlay')}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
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
  const [webcamOn, setWebcamOn] = useState(false)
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
  const micMuted = Boolean(session?.micMuted)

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
            label={t('draw.rec.discard')}
            danger
            onClick={() => void sendMessage({ type: 'RECORDER_DISCARD' })}
          >
            <Trash2Icon />
          </ToolbarIconButton>
        </>
      )}
      <ToolbarIconButton
        label={t('draw.rec.blur')}
        pressed={pageTool === 'blur'}
        onClick={() => pickTool('blur')}
      >
        <Grid3x3Icon />
      </ToolbarIconButton>
      <ToolbarIconButton
        label={t('draw.rec.spotlight')}
        pressed={pageTool === 'spotlight'}
        onClick={() => pickTool('spotlight')}
      >
        <FocusIcon />
      </ToolbarIconButton>
      <ToolbarIconButton
        label={t('draw.rec.click')}
        pressed={pageTool === 'click'}
        onClick={() => pickTool('click')}
      >
        <MousePointerClickIcon />
      </ToolbarIconButton>
      <ToolbarIconButton
        label={t('draw.rec.trail')}
        pressed={pageTool === 'trail'}
        onClick={() => pickTool('trail')}
      >
        <SplineIcon />
      </ToolbarIconButton>
      <ToolbarIconButton
        label={t('draw.rec.pointer')}
        pressed={pageTool === 'pointer'}
        onClick={() => pickTool('pointer')}
      >
        <MousePointer2Icon />
      </ToolbarIconButton>
      <ToolbarIconButton
        label={micMuted ? t('draw.rec.micUnmute') : t('draw.rec.micMute')}
        pressed={micMuted}
        onClick={() => void sendMessage({ type: 'RECORDER_SET_MIC_MUTED', muted: !micMuted })}
      >
        {micMuted ? <MicOffIcon /> : <MicIcon />}
      </ToolbarIconButton>
      <ToolbarIconButton
        label={t('draw.rec.camera')}
        pressed={webcamOn}
        onClick={() => {
          setWebcamOn((on) => !on)
          sendOverlay({ op: 'webcam' })
        }}
      >
        <VideoIcon />
      </ToolbarIconButton>
    </div>
  )
}

export function OverlayToolbar({
  onClickPage,
  onOpenTab,
  onCloseOverlay,
  onOpenLibrary,
  seeThrough = false,
  onToggleSeeThrough,
  recording = false,
  pageTool = 'pointer',
  onPageTool,
}: {
  onClickPage?: () => void
  onOpenTab?: () => void
  onCloseOverlay?: () => void
  onOpenLibrary?: () => void
  seeThrough?: boolean
  onToggleSeeThrough?: () => void
  recording?: boolean
  pageTool?: RecordingPageTool
  onPageTool?: (tool: RecordingPageTool) => void
}) {
  const { t } = useTranslation()
  const { session, now } = useRecorderSession(recording)
  const recordingActive = recording
  const [movableToolbar] = usePageDrawMovableToolbar()
  const movable = pageDrawToolbarIsMovable(recordingActive, movableToolbar)
  const [collapsed, setCollapsed] = useState(() => recordingActive && readToolbarCollapsed())

  useEffect(() => {
    if (!recordingActive) return
    if (pageTool === 'blur') sendOverlay({ op: 'tool', tool: 'blur' })
    else sendOverlay({ op: 'cursor', mode: pageTool })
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
          <RecordingControls session={session} now={now} pageTool={pageTool} onPageTool={onPageTool} />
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
          <OverlayMoreMenu
            onOpenLibrary={onOpenLibrary}
            onOpenTab={onOpenTab}
            onClickPage={onClickPage}
            onCloseOverlay={onCloseOverlay}
          />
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
        </div>
      </OverlayToolbarPortal>
    </>
  )
}
