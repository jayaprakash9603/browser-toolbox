import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'

/** Custom element the in-page full simulator mounts on the host tab. */
export const SIMULATOR_OVERLAY_HOST = 'mobile-sim-full'

export function canOverlaySimulatorOnTab(tabUrl: string | undefined, targetUrl: string): boolean {
  if (!tabUrl || isRestrictedCaptureUrl(tabUrl) || isRestrictedCaptureUrl(targetUrl)) return false
  if (!/^https?:/i.test(tabUrl) || !/^https?:/i.test(targetUrl)) return false
  try {
    return new URL(tabUrl).origin === new URL(targetUrl).origin
  } catch {
    return false
  }
}
