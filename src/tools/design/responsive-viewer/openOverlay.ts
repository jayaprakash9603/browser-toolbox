import { getActiveWebTab } from '@/chrome/contentScriptClient'
import { sendMessage } from '@/core/messaging'
import { requestSiteAccess } from '@/core/permissions/siteAccess'

export async function openSimulatorOverlayFromUi(opts: { url?: string; deviceId?: string } = {}): Promise<'overlay' | 'tab'> {
  const tab = await getActiveWebTab().catch(() => undefined)
  const target = opts.url ?? tab?.url
  if (target) await requestSiteAccess(target)
  const result = await sendMessage<{ opened: 'overlay' | 'tab'; reason?: string }>({
    type: 'SIMULATOR_OPEN_OVERLAY',
    url: target,
    deviceId: opts.deviceId,
    tabId: tab?.id,
  })
  const opened = result?.opened ?? 'tab'
  if (opened === 'overlay' && !result?.reason) {
    try {
      window.close()
    } catch {
      /* not running in a closable One Panel surface */
    }
  }
  return opened
}
