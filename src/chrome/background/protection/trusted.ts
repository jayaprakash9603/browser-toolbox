import { buildProceedOnceRule, proceedOnceRuleId } from '@/core/protection'
import { normalizeHostname } from '@/core/adblock/hostname'
import { createLogger } from '@/core/logging'

import { grantOneUseException } from './oneUseExceptions'

const logger = createLogger('protection-trusted')

export async function allowProceedOnce(url: string, tabId: number | undefined): Promise<void> {
  if (tabId == null) return
  const granted = await grantOneUseException(tabId, url)
  if (!granted) return
  const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  const rule = buildProceedOnceRule(host)
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [proceedOnceRuleId(host)],
      addRules: [rule],
    })
  } catch (error) {
    logger.warn('proceed-once session rule failed', error)
  }
}

export function normalizeTrustedHostInput(raw: string): string | null {
  return normalizeHostname(raw)
}
