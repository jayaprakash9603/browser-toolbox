import { Fragment, useEffect, useState } from 'react'
import {
  BookmarkIcon,
  ExternalLinkIcon,
  GlobeIcon,
  InfoIcon,
  LinkIcon,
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

/**
 * The side strip: a slim vertical bar that sits just outside the preview card. Its buttons are the
 * card's quick actions. Navigation is forwarded to the card; pin, layout and close go to the host.
 */
export function LinkPreviewStrip() {
  const [state, setState] = useState<StripState | null>(null)
  const favorites = useFavorites(state?.url, state?.label ?? '')
  const [layoutOpen, setLayoutOpen] = useState(false)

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
    const granted = await chrome.permissions
      .contains({ permissions: ['bookmarks'] })
      .catch(() => false)
    if (!granted) {
      window.alert(
        'Turn on the bookmarks permission in Browser Toolbox settings to save bookmarks.',
      )
      return
    }
    await chrome.bookmarks.create({ title: state?.label || url, url })
  }

  const buttons: {
    label: string
    icon: React.ReactNode
    run: () => void
    active?: boolean
    disabled?: boolean
    /** The layout button: its choices are listed right under it while open. */
    expands?: boolean
  }[] = [
    {
      label: 'Open in new tab',
      icon: <ExternalLinkIcon />,
      run: () => url && window.open(url, '_blank', 'noopener,noreferrer'),
    },
    { label: 'Open in current tab', icon: <GlobeIcon />, run: () => act('open-here') },
    { label: 'Reload preview', icon: <RotateCwIcon />, run: () => act('reload') },
    {
      label: 'Search this site',
      icon: <SearchIcon />,
      run: () =>
        host &&
        window.open(
          `https://www.google.com/search?q=site:${encodeURIComponent(host)}`,
          '_blank',
          'noopener',
        ),
    },
    { label: 'Add bookmark', icon: <BookmarkIcon />, run: () => void addBookmark() },
    {
      label: 'Copy link',
      icon: <LinkIcon />,
      run: () => url && void navigator.clipboard.writeText(url),
    },
    {
      label: favorites.saved ? 'Remove from favourites' : 'Add to favourites',
      icon: <StarIcon fill={favorites.saved ? 'currentColor' : 'none'} />,
      run: () => favorites.toggle(),
      active: favorites.saved,
    },
    {
      label: 'Security and details',
      icon: <ShieldIcon />,
      run: () => act('toggle-info'),
      active: state?.infoOpen,
    },
    { label: 'Preview information', icon: <InfoIcon />, run: () => act('toggle-info') },
    {
      label: `Layout: ${DOCK_LABEL[dock]}`,
      icon: <DockIcon />,
      run: () => setLayoutOpen((open) => !open),
      active: layoutOpen,
      expands: true,
    },
    {
      label: state?.pinned ? 'Unpin preview' : 'Pin preview',
      icon: state?.pinned ? <PinOffIcon /> : <PinIcon />,
      run: () => send({ type: 'pin' }),
      active: state?.pinned,
    },
    { label: 'Close preview', icon: <XIcon />, run: () => send({ type: 'close' }) },
  ]

  return (
    <nav
      aria-label="Preview actions"
      className="bg-card text-card-foreground border-border flex h-full w-full flex-col items-center gap-0.5 overflow-x-hidden overflow-y-auto rounded-2xl border px-1 py-1.5 shadow-xl"
    >
      {buttons.map((item) => (
        <Fragment key={item.label}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={item.label}
            title={item.label}
            aria-pressed={item.active}
            aria-expanded={item.expands ? layoutOpen : undefined}
            disabled={item.disabled || !state}
            onClick={item.run}
            className={item.active ? 'bg-primary/15 text-primary hover:bg-primary/20' : undefined}
          >
            {item.icon}
          </Button>
          {item.expands &&
            layoutOpen &&
            DOCK_ORDER.map((option) => {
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
                  className={`ml-1 ${option === dock ? 'bg-primary/15 text-primary hover:bg-primary/20' : ''}`}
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
