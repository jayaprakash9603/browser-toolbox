import { extensionApi } from '@/platform/browser'

/**
 * Firefox only accepts permissions.request while the user gesture is still active, so the
 * request is issued synchronously here: no await may run before it.
 */
export function requestPermissionsFromGesture(request: chrome.permissions.Permissions): Promise<boolean> {
  const permissions = extensionApi()?.permissions
  if (!permissions?.request) return Promise.resolve(false)
  try {
    return permissions.request(request).catch(() => false)
  } catch {
    return Promise.resolve(false)
  }
}
