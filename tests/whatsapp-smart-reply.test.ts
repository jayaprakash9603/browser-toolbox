import { describe, expect, it } from 'vitest'

import {
  findSmartReply,
  hasActiveSmartReplyRule,
  isChatExcluded,
  isCooldownActive,
  parseExcludedChats,
  smartReplyKey,
} from '@/core/sites/whatsapp'
import type { SmartReplyRule } from '@/core/sites/whatsapp'

function rule(overrides: Partial<SmartReplyRule> = {}): SmartReplyRule {
  return {
    id: 'r1',
    name: 'Hello',
    pattern: 'hello',
    isRegex: false,
    reply: 'how are you',
    enabled: true,
    cooldownMinutes: 5,
    excludeChats: '',
    ...overrides,
  }
}

describe('smart reply matching', () => {
  it('replies to a matching chat message', () => {
    const match = findSmartReply([rule()], 'Hello there', '919876543210@c.us', 1_000, new Map())
    expect(match?.reply).toBe('how are you')
  })

  it('never matches a rule with an empty pattern', () => {
    expect(findSmartReply([rule({ pattern: '   ' })], 'anything', '919876543210@c.us', 1_000, new Map())).toBeNull()
  })

  it('skips disabled rules and rules with an empty reply', () => {
    const rules = [rule({ enabled: false }), rule({ id: 'r2', reply: '  ' })]
    expect(findSmartReply(rules, 'hello', '919876543210@c.us', 1_000, new Map())).toBeNull()
  })

  it('blocks a rule while its cooldown for the same chat is still running', () => {
    const now = 10 * 60_000
    const last = new Map([[smartReplyKey('r1', '919876543210@c.us'), now - 60_000]])
    expect(findSmartReply([rule()], 'hello', '919876543210@c.us', now, last)).toBeNull()
  })

  it('replies again to a different chat while another chat is in cooldown', () => {
    const now = 10 * 60_000
    const last = new Map([[smartReplyKey('r1', '919876543210@c.us'), now - 60_000]])
    expect(findSmartReply([rule()], 'hello', '911111111111@c.us', now, last)).not.toBeNull()
  })

  it('does not reply to a chat listed in the rule exclusions', () => {
    const rules = [rule({ excludeChats: '+91 98765 43210, Boss' })]
    expect(findSmartReply(rules, 'hello', '919876543210@c.us', 1_000, new Map())).toBeNull()
  })
})

describe('excluded chats', () => {
  it('splits entries on commas, semicolons and new lines', () => {
    expect(parseExcludedChats('a, b;c\n d ')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('matches numbers by digits and ignores name entries for numeric chats', () => {
    expect(isChatExcluded('+919876543210', '919876543210@c.us')).toBe(true)
    expect(isChatExcluded('Boss', '919876543210@c.us')).toBe(false)
  })

  it('matches an exact serialized chat id', () => {
    expect(isChatExcluded('123456@g.us', '123456@g.us')).toBe(true)
  })
})

describe('cooldown and chat kind', () => {
  it('treats no previous reply as not in cooldown', () => {
    expect(isCooldownActive(undefined, 5, 1_000)).toBe(false)
  })

  it('ends cooldown exactly at the configured minutes', () => {
    expect(isCooldownActive(0, 5, 5 * 60_000 - 1)).toBe(true)
    expect(isCooldownActive(0, 5, 5 * 60_000)).toBe(false)
  })

  it('reports whether any rule can actually reply', () => {
    expect(hasActiveSmartReplyRule([rule({ enabled: false })])).toBe(false)
    expect(hasActiveSmartReplyRule([rule({ pattern: '' })])).toBe(false)
    expect(hasActiveSmartReplyRule([rule()])).toBe(true)
  })
})
