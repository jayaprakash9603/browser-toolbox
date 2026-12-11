const SUSPICIOUS_BADGE_TEXT = '!'
const SUSPICIOUS_BADGE_COLOR = '#d97706'

const flaggedKeys = new Map<number, string>()

export function flagSuspiciousNavigation(tabId: number, key: string): void {
  if (tabId < 0) return
  if (flaggedKeys.get(tabId) === key) return
  flaggedKeys.set(tabId, key)
  void chrome.action.setBadgeBackgroundColor({ color: SUSPICIOUS_BADGE_COLOR, tabId })
  void chrome.action.setBadgeText({ text: SUSPICIOUS_BADGE_TEXT, tabId })
}

export function clearSuspiciousFlag(tabId: number): void {
  if (!flaggedKeys.delete(tabId)) return
  void chrome.action.setBadgeText({ text: '', tabId })
}
