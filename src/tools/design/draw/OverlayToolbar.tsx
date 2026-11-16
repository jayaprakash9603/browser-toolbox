import { AppWindowIcon, ExternalLinkIcon, GlobeIcon, MousePointerClickIcon, XIcon } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { ensureOverlayToolbarMount } from './overlayToolbarMount'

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

function ToolbarIconButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function OverlayToolbar({
  onClickPage,
  onOpenTab,
  onCloseOverlay,
  seeThrough = false,
  onToggleSeeThrough,
}: {
  onClickPage?: () => void
  onOpenTab?: () => void
  onCloseOverlay?: () => void
  seeThrough?: boolean
  onToggleSeeThrough?: () => void
}) {
  const { t } = useTranslation()
  if (!onClickPage && !onOpenTab && !onCloseOverlay && !onToggleSeeThrough) return null

  return (
    <OverlayToolbarPortal>
      {onToggleSeeThrough ? (
        <ToolbarIconButton
          label={seeThrough ? t('draw.coverPage') : t('draw.showWebsite')}
          pressed={seeThrough}
          onClick={onToggleSeeThrough}
        >
          {seeThrough ? <AppWindowIcon /> : <GlobeIcon />}
        </ToolbarIconButton>
      ) : null}
      {onClickPage ? (
        <ToolbarIconButton label={t('draw.clickPage')} onClick={onClickPage}>
          <MousePointerClickIcon />
        </ToolbarIconButton>
      ) : null}
      {onOpenTab ? (
        <ToolbarIconButton label={t('draw.openTab')} onClick={onOpenTab}>
          <ExternalLinkIcon />
        </ToolbarIconButton>
      ) : null}
      {onCloseOverlay ? (
        <ToolbarIconButton label={t('draw.closeOverlay')} onClick={onCloseOverlay}>
          <XIcon />
        </ToolbarIconButton>
      ) : null}
    </OverlayToolbarPortal>
  )
}
