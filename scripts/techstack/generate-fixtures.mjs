import fs from 'node:fs'
import path from 'node:path'

import { FIXTURES_DIR, SHARDS_DIR } from './paths.mjs'

function emptySignals() {
  return {
    url: 'https://example.com/page',
    scripts: [],
    resources: [],
    inlineScripts: '',
    meta: {},
    headers: {},
    cookies: [],
    jsValues: {},
    domMatches: [],
    html: '',
    xhrHosts: [],
    htmlComments: '',
    cssText: '',
    pageText: '',
    scriptBodyText: '',
    robotsText: '',
    scriptResponseText: '',
  }
}

function firstLiteral(regex) {
  const stripped = regex.replace(/^\^/, '').replace(/\$$/, '')
  const match = stripped.match(/[a-z0-9][a-z0-9._-]{3,}/i)
  return match?.[0] ?? 'example'
}

function positiveSignals(rule) {
  const signals = emptySignals()
  if (rule.src?.length) {
    const token = firstLiteral(rule.src[0])
    signals.scripts = [`https://static.example.net/${token}/app.js`]
    signals.resources = signals.scripts
  }
  if (rule.html?.length) signals.html = `<!-- ${firstLiteral(rule.html[0])} -->`
  if (rule.text?.length) signals.pageText = firstLiteral(rule.text[0])
  if (rule.css?.length) signals.cssText = `.${firstLiteral(rule.css[0])}{}`
  if (rule.cookies?.length) signals.cookies = [firstLiteral(rule.cookies[0])]
  if (rule.js) {
    const key = Object.keys(rule.js)[0]
    if (key) signals.jsValues[key] = rule.js[key] ? '1.0.0' : ''
  }
  if (rule.meta) {
    const key = Object.keys(rule.meta)[0]
    if (key) signals.meta[key] = 'detected'
  }
  if (rule.headers) {
    const key = Object.keys(rule.headers)[0]
    if (key) signals.headers[key.toLowerCase()] = 'detected'
  }
  if (rule.dom?.length) signals.domMatches = [rule.dom[0]]
  if (rule.url?.length) signals.url = `https://example.com/${firstLiteral(rule.url[0])}`
  if (rule.xhr?.length) signals.xhrHosts = [firstLiteral(rule.xhr[0]).replace(/\\\./g, '.')]
  if (rule.scriptBodies?.length) signals.scriptBodyText = firstLiteral(rule.scriptBodies[0])
  if (rule.robots?.length) signals.robotsText = firstLiteral(rule.robots[0])
  if (rule.comments?.length) signals.htmlComments = firstLiteral(rule.comments[0])
  return signals
}

function nearMissSignals(positive) {
  const miss = structuredClone(positive)
  miss.url = 'https://notdetected.example/none'
  miss.scripts = []
  miss.resources = []
  miss.html = ''
  miss.cookies = []
  miss.domMatches = []
  miss.jsValues = {}
  miss.meta = {}
  miss.headers = {}
  return miss
}

function loadShardRules() {
  const rules = []
  for (const file of fs.readdirSync(SHARDS_DIR)) {
    if (!file.endsWith('.json')) continue
    const shard = JSON.parse(fs.readFileSync(path.join(SHARDS_DIR, file), 'utf8'))
    for (const rule of shard.rules ?? []) rules.push({ group: file.replace('.json', ''), rule })
  }
  return rules
}

export function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true })
  const grouped = new Map()
  for (const { group, rule } of loadShardRules()) {
    const positive = positiveSignals(rule)
    const negative = nearMissSignals(positive)
    const list = grouped.get(group) ?? []
    list.push({ name: rule.name, positive, negative })
    grouped.set(group, list)
  }
  for (const [group, fixtures] of grouped.entries()) {
    const out = path.join(FIXTURES_DIR, `${group}.fixtures.json`)
    fs.writeFileSync(out, `${JSON.stringify({ group, count: fixtures.length, fixtures }, null, 2)}\n`)
    console.log(`fixtures ${group}: ${fixtures.length}`)
  }
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('generate-fixtures.mjs')) {
  main()
}