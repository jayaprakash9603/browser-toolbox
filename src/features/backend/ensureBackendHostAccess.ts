import { normalizeBaseUrl } from '@/core/backend/url'
import { hasHostAccess, requestHostAccess } from '@/core/permissions/originPermissions'

/** Host permission must be requested from the panel (user gesture), not the service worker. */
export async function ensureBackendHostAccess(rawUrl: string): Promise<string> {
  const normalized = normalizeBaseUrl(rawUrl)
  if (!normalized) throw new TypeError('Enter a valid http(s) backend URL')
  if (await hasHostAccess(normalized)) return normalized
  const granted = await requestHostAccess(normalized)
  if (!granted) {
    throw new TypeError(
      'Host permission was not granted. Click Allow in the browser prompt, then try Save & connect again.',
    )
  }
  return normalized
}