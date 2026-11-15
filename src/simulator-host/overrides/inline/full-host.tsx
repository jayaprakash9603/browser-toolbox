import type { Root } from 'react-dom/client'

import { installTooltips } from '@msim/lib/tooltips'
import { consumeReloadHotkey, reloadDeviceIframes } from '../../reloadHotkey'
import { documentStyles, shadowStyles } from './styles'

declare global {
  interface Window {
    __msimHost?: { mode: 'inpage'; close: () => void; container?: HTMLElement }
  }
}

/**
 * The full simulator drawn in a website's own tab, over the page. Toolbox cover: popover,
 * opaque host, scroll lock, and overlay-closed message for Compact Viewer framing.
 */

type Mounted = { host: HTMLElement; root: Root; observer: MutationObserver }

let mounted: Mounted | null = null

function onHostReloadHotkey(event: KeyboardEvent): void {
  if (!consumeReloadHotkey(event)) return
  reloadDeviceIframes(mounted?.host.shadowRoot)
}

const HOST_STYLE =
  'position:fixed!important;inset:0!important;top:0!important;right:0!important;bottom:0!important;left:0!important;' +
  'width:100%!important;height:100%!important;min-width:100%!important;min-height:100%!important;' +
  'max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;' +
  'border:0!important;border-radius:0!important;box-sizing:border-box!important;overflow:hidden!important;' +
  'display:block!important;background:#fdfcf8!important;z-index:2147483647!important;transform:none!important;'

function lockPage(): void {
  document.documentElement.classList.add('__msim-full-open')
}

function unlockPage(): void {
  document.documentElement.classList.remove('__msim-full-open')
}

export async function openFullHost(): Promise<void> {
  if (mounted) return

  const host = document.createElement('mobile-sim-full')
  host.setAttribute('style', HOST_STYLE)
  host.setAttribute('popover', 'manual')
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = shadowStyles()
  const container = document.createElement('div')
  container.setAttribute(
    'style',
    'position:absolute;inset:0;width:100%;height:100%;min-width:100%;min-height:100%;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;',
  )
  shadow.append(style, container)
  installTooltips(container, container)

  if (!document.getElementById('__msim-inline-properties')) {
    const properties = document.createElement('style')
    properties.id = '__msim-inline-properties'
    properties.textContent = documentStyles()
    document.head?.append(properties)
  }

  lockPage()
  document.documentElement.append(host)
  host.addEventListener('toggle', () => {
    if (host.matches(':popover-open')) return
    if (mounted?.host === host) closeFullHost()
  })
  try {
    host.showPopover()
  } catch {
    /* already in the tree; older engines ignore popover */
  }
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      document.documentElement.append(host)
      try {
        host.showPopover()
      } catch {
        /* ignore */
      }
    }
  })
  observer.observe(document.documentElement, { childList: true })

  window.addEventListener('keydown', onHostReloadHotkey, true)
  window.__msimHost = { mode: 'inpage', close: closeFullHost, container }
  const { renderSimulatorIn } = await import('@msim/simulator/in-page-entry')
  mounted = { host, root: renderSimulatorIn(container), observer }
}

export function isFullHostOpen(): boolean {
  return mounted !== null
}

export function closeFullHost(): void {
  const current = mounted
  if (!current) return
  mounted = null
  current.observer.disconnect()
  current.root.unmount()
  try {
    current.host.hidePopover()
  } catch {
    /* ignore */
  }
  current.host.remove()
  window.removeEventListener('keydown', onHostReloadHotkey, true)
  unlockPage()
  delete window.__msimHost
  void chrome.runtime
    .sendMessage({ type: 'SIMULATOR_OVERLAY_ACTION', action: 'closed' })
    .catch(() => undefined)
}
