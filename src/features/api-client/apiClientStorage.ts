import type { StorageAdapter } from 'postman-lite'

export const API_CLIENT_STORAGE_KEY = 'browser_toolbox_apiclient'

const MAX_HISTORY = 80
const MAX_BODY_CHARS = 32_000
const TIGHT_HISTORY = 20
const TIGHT_BODY_CHARS = 4_000

interface CompactOptions {
  maxHistory: number
  maxBodyChars: number
  dropResponses: boolean
}

const DEFAULT_COMPACT: CompactOptions = {
  maxHistory: MAX_HISTORY,
  maxBodyChars: MAX_BODY_CHARS,
  dropResponses: false,
}

function jsonClone<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, item: unknown) => {
      if (typeof item === 'bigint') return item.toString()
      if (typeof File !== 'undefined' && item instanceof File) {
        return { name: item.name, type: item.type, size: item.size }
      }
      if (typeof Blob !== 'undefined' && item instanceof Blob && !(item instanceof File)) {
        return { type: item.type, size: item.size }
      }
      return item
    }),
  ) as T
}

function clipBody<T extends { bodyText?: unknown }>(value: T | null | undefined, maxChars: number): T | null | undefined {
  if (value == null || typeof value !== 'object') return value
  const body = value.bodyText
  if (typeof body !== 'string' || body.length <= maxChars) return value
  return { ...value, bodyText: `${body.slice(0, maxChars)}\n…` }
}

function clipText(value: string, maxChars: number): string {
  return value.length <= maxChars ? value : `${value.slice(0, maxChars)}\n…`
}

function clipRequest(value: unknown, maxChars: number): unknown {
  if (!isRecord(value)) return value
  const body = value.body
  if (!isRecord(body) || typeof body.text !== 'string') return value
  return { ...value, body: { ...body, text: clipText(body.text, maxChars) } }
}

function clipFolder(value: unknown, maxChars: number): unknown {
  if (!isRecord(value)) return value
  return {
    ...value,
    requests: Array.isArray(value.requests)
      ? value.requests.map((request) => clipRequest(request, maxChars))
      : value.requests,
    folders: Array.isArray(value.folders)
      ? value.folders.map((folder) => clipFolder(folder, maxChars))
      : value.folders,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function compactApiClientState(value: unknown, options: CompactOptions = DEFAULT_COMPACT): unknown {
  if (!isRecord(value) || !Array.isArray(value.collections)) return value
  const cloned = jsonClone(value) as Record<string, unknown>
  const history = Array.isArray(cloned.history) ? cloned.history.slice(0, options.maxHistory) : []
  cloned.history = history.map((entry) => {
    if (!isRecord(entry)) return entry
    return {
      ...entry,
      requestSnapshot: clipRequest(entry.requestSnapshot, options.maxBodyChars),
      response: options.dropResponses ? null : clipBody(entry.response as { bodyText?: unknown }, options.maxBodyChars),
    }
  })
  if (Array.isArray(cloned.openTabs)) {
    cloned.openTabs = cloned.openTabs.map((tab) => {
      if (!isRecord(tab)) return tab
      return {
        ...tab,
        sending: false,
        request: clipRequest(tab.request, options.maxBodyChars),
        response: options.dropResponses ? null : clipBody(tab.response as { bodyText?: unknown }, options.maxBodyChars),
      }
    })
  }
  if (options.dropResponses && Array.isArray(cloned.collections)) {
    cloned.collections = cloned.collections.map((collection) => clipFolder(collection, options.maxBodyChars))
  }
  return cloned
}

function quotaFailed(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /quota|QUOTA|maximum|too large|json/i.test(message)
}

export function createToolboxApiClientStorage(): StorageAdapter {
  return {
    async get<T>(key: string): Promise<T | null> {
      try {
        const result = await chrome.storage.local.get(key)
        return (result[key] as T | undefined) ?? null
      } catch {
        return null
      }
    },
    async set<T>(key: string, value: T): Promise<void> {
      const attempts = [
        compactApiClientState(value),
        compactApiClientState(value, { maxHistory: TIGHT_HISTORY, maxBodyChars: TIGHT_BODY_CHARS, dropResponses: false }),
        compactApiClientState(value, { maxHistory: TIGHT_HISTORY, maxBodyChars: TIGHT_BODY_CHARS, dropResponses: true }),
      ]
      let lastError: unknown
      for (const payload of attempts) {
        try {
          await chrome.storage.local.set({ [key]: payload })
          return
        } catch (error) {
          lastError = error
          if (!quotaFailed(error)) throw error
        }
      }
      if (lastError) throw lastError
    },
    subscribe<T>(key: string, listener: (value: T) => void): () => void {
      const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area !== 'local' || !changes[key]) return
        const next = changes[key].newValue as T | undefined
        if (next) listener(next)
      }
      chrome.storage.onChanged.addListener(handler)
      return () => chrome.storage.onChanged.removeListener(handler)
    },
  }
}

export async function flushApiClientState(state: unknown): Promise<void> {
  await createToolboxApiClientStorage().set(API_CLIENT_STORAGE_KEY, state)
}

export function apiClientWorkspaceSnapshot(state: {
  collections: unknown
  environments: unknown
  activeEnvironmentId: unknown
  globals: unknown
  runtimeVariables: unknown
  openTabs: unknown
  activeTabId: unknown
  history: unknown
  settings: unknown
  cookieDomains: unknown
  cookieWhitelist: unknown
}) {
  return {
    collections: state.collections,
    environments: state.environments,
    activeEnvironmentId: state.activeEnvironmentId,
    globals: state.globals,
    runtimeVariables: state.runtimeVariables,
    openTabs: state.openTabs,
    activeTabId: state.activeTabId,
    history: state.history,
    settings: state.settings,
    cookieDomains: state.cookieDomains,
    cookieWhitelist: state.cookieWhitelist,
  }
}
