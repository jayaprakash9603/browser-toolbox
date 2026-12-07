/** Session rule used only while Smart Link Preview is enabled. */
export const LINK_PREVIEW_FRAMING_RULE_ID = 91_105

const RULE_PRIORITY = 3_000
const LINK_PREVIEW_RESOURCE_TYPES = [
  'sub_frame',
  'xmlhttprequest',
] as chrome.declarativeNetRequest.ResourceType[]

const REMOVE_X_FRAME_OPTIONS: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [
  { header: 'x-frame-options', operation: 'remove' },
]

function buildRule(): chrome.declarativeNetRequest.Rule | null {
  const extensionId = globalThis.chrome?.runtime?.id
  if (!extensionId) return null
  return {
    id: LINK_PREVIEW_FRAMING_RULE_ID,
    priority: RULE_PRIORITY,
    action: {
      type: 'modifyHeaders',
      responseHeaders: REMOVE_X_FRAME_OPTIONS,
    },
    condition: {
      initiatorDomains: [extensionId],
      resourceTypes: LINK_PREVIEW_RESOURCE_TYPES,
    },
  }
}

/**
 * Removes X-Frame-Options only from responses requested by an extension-origin preview.
 *
 * The XMLHttpRequest resource type keeps the background metadata fetch consistent with the
 * document that the card will frame. The sub-frame match is the part that actually lets a
 * SAMEORIGIN page render inside the card.
 */
export function buildLinkPreviewFramingRules(): chrome.declarativeNetRequest.Rule[] {
  const rule = buildRule()
  return rule ? [rule] : []
}

let updateQueue: Promise<boolean> = Promise.resolve(true)

export function setLinkPreviewFramingAllowed(allowed: boolean): Promise<boolean> {
  const run = updateQueue.then(async () => {
    const dnr = globalThis.chrome?.declarativeNetRequest
    if (!dnr?.updateSessionRules || !globalThis.chrome?.runtime?.id) return false
    try {
      await dnr.updateSessionRules({
        removeRuleIds: [LINK_PREVIEW_FRAMING_RULE_ID],
        addRules: allowed ? buildLinkPreviewFramingRules() : [],
      })
      return true
    } catch {
      return false
    }
  })
  updateQueue = run.catch(() => false)
  return run
}
