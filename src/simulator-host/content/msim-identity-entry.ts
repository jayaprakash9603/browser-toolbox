import '@msim-upstream/content/mobile-identity'

import { consumeReloadHotkey } from '../reloadHotkey'
import { installKeepInDeviceFrame } from './keepInDeviceFrame'

const FRAME_PREFIX = '__msim:'

/**
 * F5 / Ctrl+R inside a device iframe would reload the host tab. Keep the overlay and refresh
 * only this frame (same-origin with the in-page host).
 */
function interceptDeviceFrameReload(): void {
  if (window === window.top || !window.name.startsWith(FRAME_PREFIX)) return
  window.addEventListener(
    'keydown',
    (event) => {
      if (!consumeReloadHotkey(event)) return
      location.reload()
    },
    true,
  )
}

interceptDeviceFrameReload()
installKeepInDeviceFrame()
