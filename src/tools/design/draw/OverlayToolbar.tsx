import { ExternalLinkIcon, MousePointerClickIcon, XIcon } from 'lucide-react'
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
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick}>
      {children}
    </button>
  )
}

export function OverlayToolbar({
  onClickPage,
  onOpenTab,
  onCloseOverlay,
}: {
  onClickPage?: () => void
  onOpenTab?: () => void
  onCloseOverlay?: () => void
}) {
  const { t } = useTranslation()
  if (!onClickPage && !onOpenTab && !onCloseOverlay) return null

  return (
    <OverlayToolbarPortal>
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
