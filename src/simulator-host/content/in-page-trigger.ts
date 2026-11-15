import type { FullTabMessage } from '@msim/shared/messages'

/**
 * Stays small on every website: the full simulator is loaded only when the extension asks.
 */
chrome.runtime.onMessage.addListener((message: FullTabMessage) => {
  if (message?.__msimFull !== 'open') return
  void import('@msim/inline/full-host').then((host) => host.openFullHost())
})
