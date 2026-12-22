import type { TechRule } from '../types'

import advertising from './shards/advertising.json'
import analytics from './shards/analytics.json'
import cms from './shards/cms.json'
import commerce from './shards/commerce.json'
import embeds from './shards/embeds.json'
import frontend from './shards/frontend.json'
import infrastructure from './shards/infrastructure.json'
import misc from './shards/misc.json'
import monitoring from './shards/monitoring.json'

export type CatalogTechRule = TechRule & { provenance?: 'independent' | 'synthesized' }

type ShardFile = { rules: CatalogTechRule[] }

const SHARDS: CatalogTechRule[][] = [
  advertising,
  analytics,
  cms,
  commerce,
  embeds,
  frontend,
  infrastructure,
  misc,
  monitoring,
].map((shard) => (shard as ShardFile).rules)

function mergeRules(shards: CatalogTechRule[][]): CatalogTechRule[] {
  const byName = new Map<string, CatalogTechRule>()
  for (const list of shards) {
    for (const rule of list) {
      const current = byName.get(rule.name)
      if (!current) {
        byName.set(rule.name, rule)
        continue
      }
      if (current.provenance === 'independent') continue
      if (rule.provenance === 'independent') {
        byName.set(rule.name, rule)
        continue
      }
      byName.set(rule.name, rule)
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export const CATALOG_RULES = mergeRules(SHARDS)

const TOKEN_MIN = 4

function literalTokens(value: string): string[] {
  const lower = value.toLowerCase()
  const tokens = new Set<string>()
  let chunk = ''
  for (const ch of lower) {
    if (/[a-z0-9._-]/.test(ch)) {
      chunk += ch
      continue
    }
    if (chunk.length >= TOKEN_MIN) tokens.add(chunk)
    chunk = ''
  }
  if (chunk.length >= TOKEN_MIN) tokens.add(chunk)
  return [...tokens]
}

function ruleLiteralTokens(rule: CatalogTechRule): string[] {
  const parts: string[] = []
  const pushList = (list: string[] | undefined) => {
    for (const item of list ?? []) parts.push(...literalTokens(item))
  }
  const pushMap = (map: Record<string, string> | undefined) => {
    for (const [key, value] of Object.entries(map ?? {})) {
      parts.push(...literalTokens(key))
      pushList([value])
    }
  }

  pushList(rule.src)
  pushList(rule.url)
  pushList(rule.html)
  pushList(rule.text)
  pushList(rule.css)
  pushList(rule.xhr)
  pushList(rule.cookies)
  pushList(rule.inline)
  pushList(rule.scriptBodies)
  pushList(rule.scriptResponses)
  pushList(rule.comments)
  pushList(rule.robots)
  pushList(rule.probe)
  pushMap(rule.meta)
  pushMap(rule.headers)
  pushMap(rule.js)
  for (const selector of rule.dom ?? []) parts.push(...literalTokens(selector))
  if (rule.protocol) parts.push(rule.protocol.toLowerCase())
  return [...new Set(parts)]
}

const RULE_TOKENS = new Map<string, string[]>()
const TOKEN_TO_RULES = new Map<string, Set<string>>()

for (const rule of CATALOG_RULES) {
  const tokens = ruleLiteralTokens(rule)
  RULE_TOKENS.set(rule.name, tokens)
  if (tokens.length === 0) continue
  for (const token of tokens) {
    const bucket = TOKEN_TO_RULES.get(token) ?? new Set<string>()
    bucket.add(rule.name)
    TOKEN_TO_RULES.set(token, bucket)
  }
}

export const RULES_WITHOUT_TOKENS = CATALOG_RULES.filter((rule) => (RULE_TOKENS.get(rule.name) ?? []).length === 0)

export function candidateRuleNames(signalsHaystack: string): Set<string> {
  const lower = signalsHaystack.toLowerCase()
  const names = new Set<string>()
  for (const rule of RULES_WITHOUT_TOKENS) names.add(rule.name)
  for (const [token, rules] of TOKEN_TO_RULES.entries()) {
    if (!lower.includes(token)) continue
    for (const name of rules) names.add(name)
  }
  return names
}

export function buildSignalsHaystack(signals: {
  url: string
  scripts: string[]
  resources: string[]
  inlineScripts: string
  meta: Record<string, string>
  headers: Record<string, string>
  cookies: string[]
  jsValues: Record<string, string>
  domMatches: string[]
  html: string
  htmlComments: string
  xhrHosts: string[]
  cssText?: string
  pageText?: string
  scriptBodyText?: string
  robotsText?: string
  scriptResponseText?: string
  protocol?: string
}): string {
  const chunks = [
    signals.url,
    signals.protocol ?? '',
    signals.scripts.join('\n'),
    signals.resources.join('\n'),
    signals.inlineScripts,
    JSON.stringify(signals.meta),
    JSON.stringify(signals.headers),
    signals.cookies.join('\n'),
    JSON.stringify(signals.jsValues),
    signals.domMatches.join('\n'),
    signals.html,
    signals.htmlComments,
    signals.xhrHosts.join('\n'),
    signals.cssText ?? '',
    signals.pageText ?? '',
    signals.scriptBodyText ?? '',
    signals.robotsText ?? '',
    signals.scriptResponseText ?? '',
  ]
  return chunks.join('\n').toLowerCase()
}