import { applyTemplateVariables, matchesSmartReply, spinText } from './helpers'
import type { SmartReplyRule } from './types'

const EXCLUDE_SEPARATORS = /[\n,;]+/
const MS_PER_MINUTE = 60_000

export interface SmartReplyMatch {
  rule: SmartReplyRule
  reply: string
}

export function parseExcludedChats(raw: string): string[] {
  return raw
    .split(EXCLUDE_SEPARATORS)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

export function isChatExcluded(excludeRaw: string, chatId: string): boolean {
  const chatUser = chatId.split('@')[0] ?? ''
  return parseExcludedChats(excludeRaw).some((entry) => {
    if (entry === chatId) return true
    const entryDigits = entry.replace(/\D/g, '')
    return chatUser.length > 0 && entryDigits.length > 0 && entryDigits === chatUser
  })
}

export function smartReplyKey(ruleId: string, chatId: string): string {
  return `${ruleId}|${chatId}`
}

export function isCooldownActive(lastRepliedAt: number | undefined, cooldownMinutes: number, now: number): boolean {
  if (lastRepliedAt == null) return false
  return now - lastRepliedAt < Math.max(0, cooldownMinutes) * MS_PER_MINUTE
}

export function findSmartReply(
  rules: SmartReplyRule[],
  text: string,
  chatId: string,
  now: number,
  lastRepliedAt: ReadonlyMap<string, number>,
): SmartReplyMatch | null {
  for (const rule of rules) {
    if (!rule.enabled) continue
    if (!rule.pattern.trim() || !rule.reply.trim()) continue
    if (isChatExcluded(rule.excludeChats, chatId)) continue
    if (isCooldownActive(lastRepliedAt.get(smartReplyKey(rule.id, chatId)), rule.cooldownMinutes, now)) continue
    if (!matchesSmartReply(text, rule.pattern, rule.isRegex)) continue
    return { rule, reply: spinText(applyTemplateVariables(rule.reply, {})) }
  }
  return null
}

export function hasActiveSmartReplyRule(rules: SmartReplyRule[]): boolean {
  return rules.some((rule) => rule.enabled && rule.pattern.trim().length > 0 && rule.reply.trim().length > 0)
}
