import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  compactApiClientState,
  createToolboxApiClientStorage,
} from '@/features/api-client/apiClientStorage'
import {
  collectionHasRequest,
  requestNameFromSend,
  saveRequestIntoCollections,
  subscribeSentRequestsToCollections,
} from '@/features/api-client/persistSentWorkspace'

afterEach(() => {
  vi.mocked(chrome.storage.local.set).mockClear()
  vi.mocked(chrome.storage.local.get).mockClear()
})

describe('compactApiClientState', () => {
  it('keeps collections and trims oversized history bodies', () => {
    const compacted = compactApiClientState({
      collections: [{ id: 'col', name: 'My Collection', folders: [], requests: [{ id: 'req-1' }] }],
      history: [
        {
          id: 'h1',
          requestSnapshot: { id: 'req-1', method: 'GET', url: 'https://example.test' },
          response: { bodyText: 'x'.repeat(40_000), status: 200 },
        },
      ],
      openTabs: [{ id: 'tab', request: { id: 'req-1' }, response: { bodyText: 'y'.repeat(40_000) } }],
    }) as {
      collections: { requests: { id: string }[] }[]
      history: { response: { bodyText: string } }[]
      openTabs: { response: { bodyText: string } }[]
    }

    expect(compacted.collections[0]?.requests[0]?.id).toBe('req-1')
    expect(compacted.history).toHaveLength(1)
    expect(compacted.history[0]?.response.bodyText.length).toBeLessThan(40_000)
    expect(compacted.openTabs[0]?.response.bodyText.length).toBeLessThan(40_000)
  })
})

describe('createToolboxApiClientStorage', () => {
  it('round-trips collection and history payloads through chrome.storage.local', async () => {
    const storage = createToolboxApiClientStorage()
    const payload = {
      collections: [{ id: 'col', name: 'My Collection', folders: [], requests: [{ id: 'req-1', method: 'GET' }] }],
      history: [{ id: 'h1', requestSnapshot: { id: 'req-1' } }],
    }
    await storage.set('browser_toolbox_apiclient', payload)
    await expect(storage.get('browser_toolbox_apiclient')).resolves.toMatchObject(payload)
  })

  it('retries a tighter snapshot when chrome storage quota is exceeded', async () => {
    vi.mocked(chrome.storage.local.set)
      .mockRejectedValueOnce(new Error('QUOTA_BYTES quota exceeded'))
      .mockResolvedValueOnce(undefined)

    await createToolboxApiClientStorage().set('browser_toolbox_apiclient', {
      collections: [{ id: 'col', name: 'My Collection', folders: [], requests: [] }],
      history: [{ id: 'h1', response: { bodyText: 'x'.repeat(1000) } }],
    })

    expect(chrome.storage.local.set).toHaveBeenCalledTimes(2)
  })
})

describe('saveRequestIntoCollections', () => {
  it('names untitled sent requests from the method and URL', () => {
    expect(
      requestNameFromSend({
        id: 'req',
        name: 'Untitled Request',
        method: 'POST',
        url: 'https://api.test/items',
      } as never),
    ).toBe('POST https://api.test/items')
  })

  it('adds a sent request to the first collection when it is not saved yet', () => {
    const request = { id: 'req-sent', method: 'POST', url: 'https://api.test/items', name: 'Untitled Request' }
    const collections = [
      { id: 'col-1', name: 'My Collection', folders: [], requests: [] as Record<string, string>[] },
    ]
    const store = {
      getState: () => ({
        collections,
        activeTabId: 'tab-1',
        openTabs: [{ request }],
        history: [],
        environments: [],
        activeEnvironmentId: null,
        globals: [],
        runtimeVariables: [],
        settings: {},
        cookieDomains: [],
        cookieWhitelist: [],
        saveActiveRequest: vi.fn(),
        addCollection: vi.fn(),
        importRequestToCollection: vi.fn((_id: string, next: Record<string, string>) => {
          collections[0].requests.push(next)
        }),
      }),
    }

    saveRequestIntoCollections(store as never, request as never)
    expect(collections[0].requests).toEqual([
      { ...request, name: 'POST https://api.test/items' },
    ])
    expect(store.getState().saveActiveRequest).not.toHaveBeenCalled()
  })

  it('updates an existing collection request instead of duplicating it', () => {
    const request = { id: 'req-sent', method: 'GET', url: 'https://api.test', name: 'List' }
    const saveActiveRequest = vi.fn()
    const importRequestToCollection = vi.fn()
    const store = {
      getState: () => ({
        collections: [{ id: 'col-1', name: 'My Collection', folders: [], requests: [request] }],
        activeTabId: 'tab-1',
        openTabs: [{ request }],
        history: [],
        environments: [],
        activeEnvironmentId: null,
        globals: [],
        runtimeVariables: [],
        settings: {},
        cookieDomains: [],
        cookieWhitelist: [],
        saveActiveRequest,
        addCollection: vi.fn(),
        importRequestToCollection,
      }),
    }

    expect(collectionHasRequest(store.getState().collections as never, 'req-sent')).toBe(true)
    saveRequestIntoCollections(store as never, request as never)
    expect(saveActiveRequest).toHaveBeenCalled()
    expect(importRequestToCollection).not.toHaveBeenCalled()
  })

  it('imports the newest history snapshot into the collection', async () => {
    const request = { id: 'req-2', method: 'GET', url: 'https://api.test/v2', name: 'Untitled Request' }
    const collections = [{ id: 'col-1', name: 'My Collection', folders: [], requests: [] as Record<string, string>[] }]
    const snapshot = () => ({
      collections,
      activeTabId: 'tab-1',
      openTabs: [{ request }],
      history: [{ id: 'h1', requestSnapshot: request }],
      environments: [],
      activeEnvironmentId: null,
      globals: [],
      runtimeVariables: [],
      settings: {},
      cookieDomains: [],
      cookieWhitelist: [],
      saveActiveRequest: vi.fn(),
      addCollection: vi.fn(),
      importRequestToCollection: vi.fn((_id: string, next: Record<string, string>) => {
        collections[0].requests.push(next)
      }),
    })
    let listener: ((state: ReturnType<typeof snapshot>) => void) | undefined
    const store = {
      getState: snapshot,
      subscribe: (fn: (state: ReturnType<typeof snapshot>) => void) => {
        listener = fn
        return () => undefined
      },
    }

    subscribeSentRequestsToCollections(store as never)
    listener?.({ ...snapshot(), history: [{ id: 'h2', requestSnapshot: request }] })
    await Promise.resolve()
    expect(collections[0].requests[0]?.id).toBe('req-2')
    expect(collections[0].requests[0]?.name).toBe('GET https://api.test/v2')
  })
})
