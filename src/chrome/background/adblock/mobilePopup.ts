import type { AdblockRuntimeProfile } from '@/platform/adblock/runtime'
import { extensionApi } from '@/platform/browser'

export const ADBLOCK_POPUP_PATH = 'adblock-popup.html'

/**
 * Firefox for Android has no sidebar, so the toolbar button opens a popup with the ad blocker
 * switch instead. Desktop browsers keep their existing panel behaviour.
 */
export async function configureMobileAdblockPopup(profile: AdblockRuntimeProfile): Promise<void> {
  const action = extensionApi()?.action
  if (!action?.setPopup) return
  const popup = profile.kind === 'mobile_firefox' ? ADBLOCK_POPUP_PATH : ''
  try {
    await action.setPopup({ popup })
  } catch {
    /* the action API may reject the call on some builds; the panel fallback still applies */
  }
}
