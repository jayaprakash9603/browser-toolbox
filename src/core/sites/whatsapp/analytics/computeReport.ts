import { countryForNumber, iso2ForCountry } from '@/core/sites/whatsapp/countries'

import type {
  AnalyticsRange,
  ChatPulseReport,
  DualSeriesPoint,
  RawDataset,
  RawMessage,
  SeriesPoint,
} from './types'

const STOP = new Set(
  'a an the and or but in on at to for of is it i you we they he she this that with as be are was were have has had do does did not'.split(
    ' ',
  ),
)

const NOISE_WORDS = new Set(
  'https http www com org net lid sticker image video audio document call log null undefined'.split(' '),
)

const SYSTEM_TYPES = new Set([
  'e2e_notification',
  'notification',
  'notification_template',
  'gp2',
  'call_log',
  'revoked',
  'protocol',
  'ciphertext',
])

const URL_RE = /https?:\/\/|www\./i
const EMOJI_RE = /\p{Extended_Pictographic}/gu
const DAY_MS = 86_400_000
const DELAYED_REPLY_MIN = 60
const SILENCE_DAYS = 7
const MAX_RESPONSE_MIN = 7 * 24 * 60

function isConversationType(type: string): boolean {
  return !SYSTEM_TYPES.has(type) && !type.startsWith('biz_content') && !type.startsWith('notification')
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function localDayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function dayKeyIndex(key: string): number {
  return Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS)
}

export function resolveRangeMs(range: AnalyticsRange): { fromMs: number | null; toMs: number | null; label: string } {
  const now = Date.now()
  if (typeof range !== 'string') {
    const fromMs = Date.parse(range.from)
    const toMs = range.to ? Date.parse(range.to) + DAY_MS - 1 : Date.now()
    return { fromMs, toMs, label: `${range.from} – ${range.to || 'now'}` }
  }
  const days: Record<string, number | null> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null }
  const d = days[range] ?? 30
  if (d === null) return { fromMs: null, toMs: now, label: 'All time' }
  return { fromMs: now - d * DAY_MS, toMs: now, label: `Last ${d} days` }
}

function filterMessages(messages: RawMessage[], fromMs: number | null, toMs: number | null): RawMessage[] {
  return messages.filter((m) => {
    if (fromMs != null && m.timestampMs < fromMs) return false
    if (toMs != null && m.timestampMs > toMs) return false
    return true
  })
}

function topN(map: Map<string, number>, n = 10): SeriesPoint[] {
  return [...map.entries()]
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, value]) => ({ label, value }))
}

function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

function groupByChat(messages: RawMessage[]): Map<string, RawMessage[]> {
  const byChat = new Map<string, RawMessage[]>()
  for (const m of messages) {
    const list = byChat.get(m.chatId) ?? []
    list.push(m)
    byChat.set(m.chatId, list)
  }
  for (const list of byChat.values()) list.sort((a, b) => a.timestampMs - b.timestampMs)
  return byChat
}

type ReplySample = { minutes: number; hour: number }

function computeReplySamples(byChat: Map<string, RawMessage[]>): ReplySample[] {
  const samples: ReplySample[] = []
  for (const list of byChat.values()) {
    for (let i = 0; i < list.length - 1; i++) {
      const incoming = list[i]
      const reply = list[i + 1]
      if (incoming.fromMe || !reply.fromMe) continue
      const minutes = (reply.timestampMs - incoming.timestampMs) / 60_000
      if (minutes < 0 || minutes >= MAX_RESPONSE_MIN) continue
      samples.push({ minutes, hour: new Date(reply.timestampMs).getHours() })
    }
  }
  return samples
}

function computeStreaks(messages: RawMessage[]): { current: number; longest: number } {
  const days = new Set(messages.map((m) => localDayKey(m.timestampMs)))
  const indexes = [...days].map(dayKeyIndex).sort((a, b) => a - b)
  let longest = 0
  let run = 0
  let previous: number | null = null
  for (const index of indexes) {
    run = previous != null && index - previous === 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = index
  }
  const cursor = new Date()
  if (!days.has(localDayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1)
  let current = 0
  for (let i = 0; i < 400 && days.has(localDayKey(cursor.getTime())); i++) {
    current++
    cursor.setDate(cursor.getDate() - 1)
  }
  return { current, longest }
}

function displaySender(author: string): string {
  const bare = author.replace(/@.*$/, '')
  if (/^\d{8,}$/.test(bare)) return `Unnamed contact …${bare.slice(-4)}`
  return author
}

export function computeReport(dataset: RawDataset, range: AnalyticsRange): ChatPulseReport {
  const { fromMs, toMs, label } = resolveRangeMs(range)
  const inRange = filterMessages(dataset.messages, fromMs, toMs)
  const messages = inRange.filter((m) => isConversationType(m.type))
  const sent = messages.filter((m) => m.fromMe).length
  const received = messages.length - sent
  const groups = new Set(messages.filter((m) => m.isGroup).map((m) => m.chatId))
  const chatIds = new Set(messages.map((m) => m.chatId))
  const unreadByChat = new Map(dataset.chats.map((c) => [c.id, c.unreadCount]))

  const daily = new Map<string, { sent: number; received: number }>()
  const hourly = Array.from({ length: 24 }, () => 0)
  const weekday = Array.from({ length: 7 }, () => 0)
  const monthly = new Map<string, number>()
  const types = new Map<string, number>()
  const byChat = new Map<string, number>()
  const byGroup = new Map<string, number>()
  const byDm = new Map<string, number>()
  const groupSenders = new Map<string, number>()
  const words = new Map<string, number>()
  const emojis = new Map<string, number>()
  let links = 0
  let media = 0
  let totalWords = 0
  let totalChars = 0
  let nightReplies = 0

  for (const m of inRange) types.set(m.type, (types.get(m.type) ?? 0) + 1)

  for (const m of messages) {
    const d = new Date(m.timestampMs)
    const dayKey = localDayKey(m.timestampMs)
    const day = daily.get(dayKey) ?? { sent: 0, received: 0 }
    if (m.fromMe) day.sent++
    else day.received++
    daily.set(dayKey, day)
    hourly[d.getHours()]++
    weekday[d.getDay()]++
    const monthKey = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
    monthly.set(monthKey, (monthly.get(monthKey) ?? 0) + 1)
    byChat.set(m.chatName, (byChat.get(m.chatName) ?? 0) + 1)
    if (m.isGroup) {
      byGroup.set(m.chatName, (byGroup.get(m.chatName) ?? 0) + 1)
      const sender = displaySender(m.authorName || m.author || 'Unknown')
      groupSenders.set(sender, (groupSenders.get(sender) ?? 0) + 1)
    } else {
      byDm.set(m.chatName, (byDm.get(m.chatName) ?? 0) + 1)
    }
    if (m.hasLink || URL_RE.test(m.body)) links++
    if (m.hasMedia) media++
    totalWords += wordCount(m.body)
    totalChars += m.body.length
    for (const w of m.body.toLowerCase().split(/\W+/)) {
      if (w.length < 3 || STOP.has(w) || NOISE_WORDS.has(w) || /\d/.test(w)) continue
      words.set(w, (words.get(w) ?? 0) + 1)
    }
    for (const e of m.body.match(EMOJI_RE) ?? []) emojis.set(e, (emojis.get(e) ?? 0) + 1)
    if (m.fromMe && (d.getHours() < 6 || d.getHours() >= 23)) nightReplies++
  }

  const silences: SeriesPoint[] = []
  const chatMessages = groupByChat(messages)
  let spanTotalMin = 0
  let spanChats = 0
  let unanswered = 0
  let readNotReplied = 0
  const starters = new Map<string, number>()
  for (const list of chatMessages.values()) {
    for (let i = 1; i < list.length; i++) {
      const gapDays = (list[i].timestampMs - list[i - 1].timestampMs) / DAY_MS
      if (gapDays > SILENCE_DAYS) silences.push({ label: list[i].chatName, value: Math.round(gapDays) })
    }
    const first = list[0]
    const last = list[list.length - 1]
    if (first.fromMe) starters.set(first.chatName, (starters.get(first.chatName) ?? 0) + 1)
    if (list.length > 1) {
      spanTotalMin += (last.timestampMs - first.timestampMs) / 60_000
      spanChats++
    }
    if (!last.fromMe) {
      unanswered++
      if ((unreadByChat.get(last.chatId) ?? 0) === 0) readNotReplied++
    }
  }
  silences.sort((a, b) => b.value - a.value)

  const replySamples = computeReplySamples(chatMessages)
  const replyMinutes = replySamples.map((s) => s.minutes).sort((a, b) => a - b)
  const medianMin = replyMinutes.length ? replyMinutes[Math.floor(replyMinutes.length / 2)] : 0
  const fastestMin = replyMinutes[0] ?? 0
  const slowestMin = replyMinutes[replyMinutes.length - 1] ?? 0
  const delayed = replyMinutes.filter((minutes) => minutes > DELAYED_REPLY_MIN).length
  const replySumByHour = Array.from({ length: 24 }, () => 0)
  const replyCountByHour = Array.from({ length: 24 }, () => 0)
  for (const s of replySamples) {
    replySumByHour[s.hour] += s.minutes
    replyCountByHour[s.hour] += 1
  }
  const responseByHour = replySumByHour.map((sum, hour) =>
    replyCountByHour[hour] ? Math.round(sum / replyCountByHour[hour]) : 0,
  )

  const countryCounts = new Map<string, { country: string; code: string; iso2: string; count: number }>()
  for (const c of dataset.chats) {
    if (c.isGroup) continue
    const digits = c.id.replace(/\D/g, '')
    if (digits.length < 8) continue
    const { country, code } = countryForNumber(digits)
    const iso2 = iso2ForCountry(country)
    const cur = countryCounts.get(country) ?? { country, code, iso2, count: 0 }
    cur.count++
    countryCounts.set(country, cur)
  }

  const unreadChats = dataset.chats.filter((c) => c.unreadCount > 0).length
  const unreadMessages = dataset.chats.reduce((n, c) => n + c.unreadCount, 0)
  const sorted = [...messages].sort((a, b) => a.timestampMs - b.timestampMs)
  const firstMs = sorted[0]?.timestampMs ?? 0
  const lastMs = sorted[sorted.length - 1]?.timestampMs ?? 0
  const daySpan = messages.length > 1 ? Math.max(1, (lastMs - firstMs) / DAY_MS) : 1

  const dailyActivity: DualSeriesPoint[] = [...daily.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, v]) => ({ label, sent: v.sent, received: v.received }))

  return {
    meta: {
      messageCount: messages.length,
      chatCount: chatIds.size,
      rangeLabel: label,
      generatedAt: new Date().toISOString(),
    },
    kpis: {
      totalMessages: messages.length,
      sent,
      received,
      chats: chatIds.size,
      groups: groups.size,
      avgPerDay: Math.round(messages.length / daySpan),
      avgResponseMin: Math.round(medianMin),
      mediaRatio: messages.length ? Math.round((media / messages.length) * 100) : 0,
      links,
      unreadChats,
      unreadMessages,
      totalWords,
      contacts: dataset.contactCount,
      blocked: dataset.blockedCount,
      labels: dataset.labelCount,
      stickers: types.get('sticker') ?? 0,
      notes: 0,
      quickReplies: 0,
    },
    dailyActivity,
    hourlyActivity: hourly,
    weekdayActivity: weekday,
    monthlyVolume: topN(monthly, 24),
    sentVsReceived: { sent, received },
    messageTypes: topN(types, 12),
    topConversations: topN(byChat),
    topGroups: topN(byGroup),
    topDms: topN(byDm),
    topGroupSenders: topN(groupSenders),
    longestSilences: silences.slice(0, 10),
    mostUnread: topN(
      new Map(dataset.chats.filter((c) => c.unreadCount > 0).map((c) => [c.name, c.unreadCount])),
    ),
    fastestReplies: [],
    responseTime: {
      medianMin: Math.round(medianMin),
      fastestMin: Math.round(fastestMin),
      slowestMin: Math.round(slowestMin),
      firstReplyMin: Math.round(fastestMin),
      byHour: responseByHour,
    },
    readNotReplied,
    avgConversationDurationMin: spanChats ? Math.round(spanTotalMin / spanChats) : 0,
    conversationStarters: topN(starters),
    nightReplies,
    delayedReplies: delayed,
    unanswered,
    streaks: computeStreaks(messages),
    account: {
      firstMessageAt: firstMs ? new Date(firstMs).toISOString() : '',
      lastMessageAt: lastMs ? new Date(lastMs).toISOString() : '',
      avgMessageLength: messages.length ? Math.round(totalChars / messages.length) : 0,
      totalWords,
    },
    topWords: topN(words, 15),
    topEmojis: topN(emojis, 12),
    countries: [...countryCounts.values()].sort((a, b) => b.count - a.count).slice(0, 15),
    optional: dataset.optional,
  }
}
