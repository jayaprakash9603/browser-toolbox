import { sendMessage } from '@/core/messaging'

export async function requestDeepScanPermissions(): Promise<boolean> {
  try {
    const granted = await chrome.permissions.request({
      permissions: ['cookies'],
      origins: ['<all_urls>'],
    })
    return granted
  } catch {
    return false
  }
}

export async function fetchHttpOnlyCookieNames(url: string): Promise<string[]> {
  const names = await sendMessage<string[]>({ type: 'TECH_STACK_COOKIE_NAMES', url })
  return names ?? []
}

export async function fetchExternalScriptBodies(urls: string[]): Promise<string> {
  const bodies = await sendMessage<string>({ type: 'TECH_STACK_FETCH_SCRIPT_BODIES', urls })
  return bodies ?? ''
}