import { registerMessageHandler } from '@/core/messaging'

const MAX_SCRIPT_FETCHES = 25
const MAX_SCRIPT_BYTES = 512_000
const FETCH_TIMEOUT_MS = 4000
const TOTAL_BUDGET_MS = 8000

async function hasCookiePermission(): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ permissions: ['cookies'] })
  } catch {
    return false
  }
}

async function cookieNamesForUrl(url: string): Promise<string[]> {
  if (!(await hasCookiePermission())) return []
  try {
    const cookies = await chrome.cookies.getAll({ url })
    return [...new Set(cookies.map((cookie) => cookie.name).filter(Boolean))]
  } catch {
    return []
  }
}

async function fetchScriptBody(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    })
    if (!response.ok) return ''
    const text = await response.text()
    return text.slice(0, MAX_SCRIPT_BYTES)
  } catch {
    return ''
  } finally {
    clearTimeout(timer)
  }
}

async function fetchScriptBodies(urls: string[]): Promise<string> {
  const unique = [...new Set(urls)].slice(0, MAX_SCRIPT_FETCHES)
  const started = Date.now()
  const parts: string[] = []
  for (const url of unique) {
    if (Date.now() - started > TOTAL_BUDGET_MS) break
    const body = await fetchScriptBody(url)
    if (body) parts.push(body)
  }
  return parts.join('\n').slice(0, MAX_SCRIPT_BYTES)
}

export function registerTechStackBackground(): void {
  registerMessageHandler('TECH_STACK_COOKIE_NAMES', (message) => {
    if (message.type !== 'TECH_STACK_COOKIE_NAMES') return []
    return cookieNamesForUrl(message.url)
  })
  registerMessageHandler('TECH_STACK_FETCH_SCRIPT_BODIES', (message) => {
    if (message.type !== 'TECH_STACK_FETCH_SCRIPT_BODIES') return ''
    return fetchScriptBodies(message.urls)
  })
}