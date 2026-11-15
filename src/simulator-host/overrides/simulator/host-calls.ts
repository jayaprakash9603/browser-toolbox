export { captureVisible, currentTabId, syncRules, tabInfo } from '@msim-upstream/simulator/host-calls'

/** Keep the site inside the simulator: overlay the current page, or the mobile-simulator tab. */
export function openInNewTab(url: string): void {
  void chrome.runtime.sendMessage({ type: 'SIMULATOR_OPEN_OVERLAY', url }).catch(() => undefined)
}
