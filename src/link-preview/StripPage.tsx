import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookmarkIcon,
  CheckIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LinkIcon,
  MinusIcon,
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PanelTopIcon,
  PinIcon,
  PinOffIcon,
  RotateCwIcon,
  SearchIcon,
  ShieldIcon,
  StarIcon,
  XIcon,
  MonitorIcon,
} from 'lucide-react'

import {
  LINK_PREVIEW_SOURCE,
  type CardAction,
  type CardToHostMessage,
  type DockMode,
  type HostToCardMessage,
  type StripState,
} from '@/core/link-preview/protocol'
import { Button } from '@/shared/components/ui/button'

import { useFavorites } from './favorites'

const DOCK_ORDER: DockMode[] = ['floating', 'right', 'left', 'top', 'bottom']
const DOCK_ICON: Record<DockMode, typeof MonitorIcon> = {
  floating: MonitorIcon,
  right: PanelRightIcon,
  left: PanelLeftIcon,
  top: PanelTopIcon,
  bottom: PanelBottomIcon,
}
const DOCK_LABEL: Record<DockMode, string> = {
  floating: 'Floating',
  right: 'Right sidebar',
  left: 'Left sidebar',
  top: 'Top bar',
  bottom: 'Bottom bar',
}

const FLASH_MS = 1100
const BOOKMARK_PERMISSION: chrome.permissions.Permissions = { permissions: ['bookmarks'] }

const STRIP_STYLES = `
.tbx-strip-button{transition:transform 160ms ease,background-color 160ms ease,color 160ms ease,box-shadow 160ms ease}
.tbx-strip-button:not(:disabled):hover{transform:scale(1.1)}
.tbx-strip-button:not(:disabled):active{transform:scale(.88)}
.tbx-strip-button[aria-pressed='true']{box-shadow:inset 0 0 0 1.5px currentColor}
.tbx-strip-button:disabled{opacity:.45}
.tbx-strip-enter{animation:tbx-strip-enter 280ms cubic-bezier(.2,.8,.2,1) both}
.tbx-strip-pop{display:inline-flex;animation:tbx-strip-pop 380ms cubic-bezier(.2,.8,.2,1)}
.tbx-strip-spin{display:inline-flex;animation:tbx-strip-spin 700ms linear}
@keyframes tbx-strip-enter{from{opacity:0;transform:translateX(10px) scale(.85)}to{opacity:1;transform:none}}
@keyframes tbx-strip-pop{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.2)}100%{transform:scale(1)}}
@keyframes tbx-strip-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.tbx-strip-button,.tbx-strip-enter,.tbx-strip-pop,.tbx-strip-spin{animation:none;transition:none}}
`

type FlashTone = 'ok' | 'error' | 'spin'
interface Flash {
  id: string
  tone: FlashTone
  stamp: number
}

type StripMessageBody = CardToHostMessage extends infer M
  ? M extends unknown
    ? Omit<M, 'source'>
    : never
  : never

function send(message: StripMessageBody): void {
  window.parent.postMessage({ source: LINK_PREVIEW_SOURCE, ...message }, '*')
}

function act(action: CardAction): void {
  send({ type: 'action', action })
}

function useStripFlash() {
  const [flash, setFlash] = useState<Flash | null>(null)
  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(null), FLASH_MS)
    return () => window.clearTimeout(timer)
  }, [flash])
  return {
    flash,
    showFlash: (id: string, tone: FlashTone) => setFlash({ id, tone, stamp: Date.now() }),
  }
}

function flashGlyph(tone: FlashTone): ReactNode {
  if (tone === 'ok') return <CheckIcon />
  if (tone === 'error') return <XIcon />
  return <RotateCwIcon />
}

function flashClass(tone: FlashTone): string {
  return tone === 'spin' ? 'tbx-strip-spin' : 'tbx-strip-pop'
}

interface StripButton {
  id: string
  label: string
  icon: ReactNode
  run: () => void
  active?: boolean
  disabled?: boolean
  expands?: boolean
}

/**
 * The side strip: a slim vertical bar that sits just outside the preview card. Its buttons are the
 * card's quick actions. Navigation is forwarded to the card; pin, layout and close go to the host.
 */
export function LinkPreviewStrip() {
  const [state, setState] = useState<StripState | null>(null)
  const favorites = useFavorites(state?.url, state?.label ?? '')
  const [layoutOpen, setLayoutOpen] = useState(false)
  const [bookmarksAllowed, setBookmarksAllowed] = useState(true)
  const { flash, showFlash } = useStripFlash()
  const navRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const report = () => send({ type: 'strip-height', height: Math.ceil(nav.getBoundingClientRect().height) })
    report()
    const observer = new ResizeObserver(report)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as HostToCardMessage | undefined
      if (event.source !== window.parent || !data || data.source !== LINK_PREVIEW_SOURCE) return
      if (data.type === 'strip-state') setState(data.state)
    }
    window.addEventListener('message', onMessage)
    send({ type: 'ready' })
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    void chrome.permissions
      .contains(BOOKMARK_PERMISSION)
      .then(setBookmarksAllowed, () => setBookmarksAllowed(false))
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state?.theme === 'dark')
  }, [state?.theme])

  const dock = state?.dock ?? 'floating'
  const DockIcon = DOCK_ICON[dock]
  const url = state?.url ?? ''
  const host = (() => {
    try {
      return new URL(url).hostname
    } catch {
      return ''
    }
  })()

  const addBookmark = async () => {
    if (!url) {
      showFlash('bookmark', 'error')
      return
    }
    try {
      await chrome.bookmarks.create({ title: state?.label || url, url })
      showFlash('bookmark', 'ok')
    } catch {
      showFlash('bookmark', 'error')
    }
  }

  const toggleFavourite = () => {
    if (!url) {
      showFlash('favourite', 'error')
      return
    }
    favorites.toggle()
    showFlash('favourite', 'ok')
  }

  const copyLink = () => {
    if (!url) {
      showFlash('copy', 'error')
      return
    }
    act('copy-link')
    showFlash('copy', 'ok')
  }

  const searchSite = () => {
    if (!host) {
      showFlash('search', 'error')
      return
    }
    window.open(`https://www.google.com/search?q=site:${encodeURIComponent(host)}`, '_blank', 'noopener')
  }

  const reload = () => {
    act('reload')
    showFlash('reload', 'spin')
  }

  const togglePin = () => {
    send({ type: 'pin' })
    showFlash('pin', 'ok')
  }

  const buttons: StripButton[] = [
    {
      id: 'open-tab',
      label: 'Open in new tab',
      icon: <ExternalLinkIcon />,
      run: () => act('open-tab'),
    },
    { id: 'open-here', label: 'Open in current tab', icon: <GlobeIcon />, run: () => act('open-here') },
    { id: 'reload', label: 'Reload preview', icon: <RotateCwIcon />, run: reload },
    { id: 'search', label: 'Search this site', icon: <SearchIcon />, run: searchSite },
    {
      id: 'bookmark',
      label: bookmarksAllowed
        ? 'Add bookmark'
        : 'Add bookmark (turn on the bookmarks permission in settings)',
      icon: <BookmarkIcon />,
      run: () => void addBookmark(),
      disabled: !bookmarksAllowed,
    },
    { id: 'copy', label: 'Copy link', icon: <LinkIcon />, run: copyLink },
    {
      id: 'favourite',
      label: favorites.saved ? 'Remove from favourites' : 'Add to favourites',
      icon: <StarIcon fill={favorites.saved ? 'currentColor' : 'none'} />,
      run: toggleFavourite,
      active: favorites.saved,
    },
    {
      id: 'info',
      label: 'Security and details',
      icon: <ShieldIcon />,
      run: () => act('toggle-info'),
      active: state?.infoOpen,
    },
    {
      id: 'layout',
      label: `Layout: ${DOCK_LABEL[dock]}`,
      icon: <DockIcon />,
      run: () => setLayoutOpen((open) => !open),
      active: layoutOpen,
      expands: true,
    },
    ...(state?.pinned
      ? [
          {
            id: 'minimize',
            label: 'Minimize preview',
            icon: <MinusIcon />,
            run: () => send({ type: 'mode', mode: 'minimized' }),
          },
        ]
      : []),
    {
      id: 'pin',
      label: state?.pinned ? 'Unpin preview' : 'Pin preview',
      icon: state?.pinned ? <PinOffIcon /> : <PinIcon />,
      run: togglePin,
      active: state?.pinned,
    },
    {
      id: 'close',
      label: 'Close preview',
      icon: <XIcon />,
      run: () => send({ type: 'close' }),
    },
  ]

  const renderIcon = (button: StripButton) => {
    if (flash?.id !== button.id) return button.icon
    return (
      <span key={flash.stamp} className={flashClass(flash.tone)}>
        {flashGlyph(flash.tone)}
      </span>
    )
  }

  const pressedClass = (pressed: boolean | undefined) =>
    pressed ? 'bg-primary/15 text-primary hover:bg-primary/20' : ''

  return (
    <nav
      ref={navRef}
      aria-label="Preview actions"
      className="bg-card text-card-foreground border-border flex w-full flex-col items-center gap-1 overflow-hidden rounded-2xl border px-1 py-2 shadow-xl"
    >
      <style>{STRIP_STYLES}</style>
      {buttons.map((button) => (
        <Fragment key={button.id}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={button.label}
            title={button.label}
            aria-pressed={button.active}
            aria-expanded={button.expands ? layoutOpen : undefined}
            disabled={button.disabled || !state}
            onClick={button.run}
            className={`tbx-strip-button ${pressedClass(button.active)}`}
          >
            {renderIcon(button)}
          </Button>
          {button.expands &&
            layoutOpen &&
            DOCK_ORDER.map((option, index) => {
              const OptionIcon = DOCK_ICON[option]
              return (
                <Button
                  key={option}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Layout: ${DOCK_LABEL[option]}`}
                  title={DOCK_LABEL[option]}
                  aria-pressed={option === dock}
                  disabled={!state}
                  onClick={() => {
                    setLayoutOpen(false)
                    send({ type: 'dock', dock: option })
                  }}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className={`tbx-strip-button tbx-strip-enter ml-1 ${pressedClass(option === dock)}`}
                >
                  <OptionIcon />
                </Button>
              )
            })}
        </Fragment>
      ))}
    </nav>
  )
}
