import { describe, expect, it } from 'vitest'

import { computeReport, resolveRangeMs, type RawDataset, type RawMessage } from '@/core/sites/whatsapp/analytics'

function msg(partial: Partial<RawMessage> & Pick<RawMessage, 'timestampMs' | 'fromMe'>): RawMessage {
  return {
    chatId: partial.chatId ?? 'c1',
    chatName: partial.chatName ?? 'Alice',
    isGroup: partial.isGroup ?? false,
    fromMe: partial.fromMe,
    timestampMs: partial.timestampMs,
    type: partial.type ?? 'chat',
    author: partial.author ?? '1',
    authorName: partial.authorName ?? 'Alice',
    body: partial.body ?? 'hello world',
    hasMedia: partial.hasMedia ?? false,
    hasLink: partial.hasLink ?? false,
  }
}

function dataset(messages: RawMessage[]): RawDataset {
  return {
    messages,
    chats: [{ id: 'c1', name: 'Alice', isGroup: false, unreadCount: 2 }],
    contactCount: 5,
    blockedCount: 1,
    labelCount: 3,
    optional: {
      channels: null,
      statusPosts: null,
      communities: null,
      calls: null,
      catalogProducts: null,
      orders: null,
    },
  }
}

describe('whatsapp analytics', () => {
  it('resolveRangeMs presets', () => {
    const r = resolveRangeMs('7d')
    expect(r.fromMs).not.toBeNull()
    expect(r.label).toContain('7')
  })

  it('filters by range and counts sent/received', () => {
    const now = Date.now()
    const data = dataset([
      msg({ fromMe: true, timestampMs: now - 86_400_000, body: 'Hi there' }),
      msg({ fromMe: false, timestampMs: now - 86_400_000, body: 'Hey' }),
    ])
    const report = computeReport(data, '30d')
    expect(report.kpis.totalMessages).toBe(2)
    expect(report.sentVsReceived.sent).toBe(1)
    expect(report.sentVsReceived.received).toBe(1)
  })

  it('computes response time between incoming and outgoing', () => {
    const t0 = Date.now() - 10 * 60_000
    const data = dataset([
      msg({ fromMe: false, timestampMs: t0, chatId: 'x', chatName: 'Bob' }),
      msg({ fromMe: true, timestampMs: t0 + 5 * 60_000, chatId: 'x', chatName: 'Bob' }),
    ])
    const report = computeReport(data, 'all')
    expect(report.responseTime.medianMin).toBeGreaterThanOrEqual(4)
  })

  it('tracks word frequency', () => {
    const data = dataset([
      msg({ fromMe: true, timestampMs: Date.now(), body: 'analytics dashboard analytics' }),
    ])
    const report = computeReport(data, 'all')
    expect(report.topWords[0]?.label).toBe('analytics')
  })

  it('maps contact countries from chat ids', () => {
    const data: RawDataset = {
      ...dataset([]),
      chats: [{ id: '441234567890@c.us', name: 'UK', isGroup: false, unreadCount: 0 }],
      messages: [],
    }
    const report = computeReport(data, 'all')
    expect(report.countries.some((c) => c.country.includes('United Kingdom'))).toBe(true)
  })

  it('streak counts active days', () => {
    const day = 86_400_000
    const start = Date.now() - 3 * day
    const data = dataset([
      msg({ fromMe: true, timestampMs: start }),
      msg({ fromMe: true, timestampMs: start + day }),
      msg({ fromMe: true, timestampMs: start + 2 * day }),
    ])
    const report = computeReport(data, 'all')
    expect(report.streaks.longest).toBeGreaterThanOrEqual(3)
  })

  it('counts unanswered chats from the last message, not an estimate', () => {
    const now = Date.now()
    const data: RawDataset = {
      ...dataset([
        msg({ fromMe: false, timestampMs: now - 3_000, chatId: 'a', chatName: 'A' }),
        msg({ fromMe: true, timestampMs: now - 2_000, chatId: 'b', chatName: 'B' }),
        msg({ fromMe: false, timestampMs: now - 1_000, chatId: 'b', chatName: 'B' }),
      ]),
      chats: [
        { id: 'a', name: 'A', isGroup: false, unreadCount: 0 },
        { id: 'b', name: 'B', isGroup: false, unreadCount: 1 },
      ],
    }
    const report = computeReport(data, 'all')
    expect(report.unanswered).toBe(2)
    expect(report.readNotReplied).toBe(1)
  })

  it('excludes system notifications from conversation counts', () => {
    const now = Date.now()
    const data = dataset([
      msg({ fromMe: false, timestampMs: now - 1_000 }),
      msg({ fromMe: false, timestampMs: now - 500, type: 'e2e_notification', body: '' }),
      msg({ fromMe: false, timestampMs: now - 400, type: 'call_log', body: '' }),
    ])
    const report = computeReport(data, 'all')
    expect(report.kpis.totalMessages).toBe(1)
    expect(report.messageTypes.some((t) => t.label === 'call_log')).toBe(true)
  })

  it('ignores identifiers in word counts and unread-free chats in most unread', () => {
    const now = Date.now()
    const data: RawDataset = {
      ...dataset([msg({ fromMe: false, timestampMs: now, body: 'visit 2wbdafa3pey8ml example' })]),
      chats: [
        { id: 'c1', name: 'Alice', isGroup: false, unreadCount: 0 },
        { id: 'c2', name: 'Bob', isGroup: false, unreadCount: 3 },
      ],
    }
    const report = computeReport(data, 'all')
    expect(report.topWords.some((w) => /\d/.test(w.label))).toBe(false)
    expect(report.mostUnread.map((c) => c.label)).toEqual(['Bob'])
  })
})
