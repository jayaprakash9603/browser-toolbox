import type { ApiRequest, Collection, CollectionFolder, useApiClientStoreApi } from 'postman-lite'

import {
  apiClientWorkspaceSnapshot,
  flushApiClientState,
} from '@/features/api-client/apiClientStorage'

type ApiClientStoreApi = ReturnType<typeof useApiClientStoreApi>

function folderHasRequest(folder: CollectionFolder, requestId: string): boolean {
  if (folder.requests.some((request) => request.id === requestId)) return true
  return (folder.folders ?? []).some((child) => folderHasRequest(child, requestId))
}

export function collectionHasRequest(collections: Collection[], requestId: string): boolean {
  return collections.some(
    (collection) =>
      collection.requests.some((request) => request.id === requestId) ||
      (collection.folders ?? []).some((folder) => folderHasRequest(folder, requestId)),
  )
}

export function requestNameFromSend(request: ApiRequest): string {
  const name = request.name?.trim()
  if (name && name.toLowerCase() !== 'untitled request') return request.name
  const label = [request.method, request.url?.trim()].filter(Boolean).join(' ')
  return label || request.name || 'Untitled Request'
}

function persistWorkspace(store: ApiClientStoreApi): void {
  void flushApiClientState(apiClientWorkspaceSnapshot(store.getState()))
}

export function saveRequestIntoCollections(store: ApiClientStoreApi, request: ApiRequest): void {
  const state = store.getState()
  if (collectionHasRequest(state.collections, request.id)) {
    if (state.activeTabId && state.openTabs.some((tab) => tab.request.id === request.id)) {
      state.saveActiveRequest()
      persistWorkspace(store)
    }
    return
  }
  if (state.collections.length === 0) state.addCollection()
  const collection = store.getState().collections[0]
  if (!collection) return
  store.getState().importRequestToCollection(
    collection.id,
    { ...request, name: requestNameFromSend(request) },
    { openTab: false },
  )
  persistWorkspace(store)
}

export function backfillCollectionsFromHistory(store: ApiClientStoreApi): void {
  const { history } = store.getState()
  const seen = new Set<string>()
  for (const entry of history) {
    const request = entry.requestSnapshot
    if (!request?.id || seen.has(request.id)) continue
    seen.add(request.id)
    saveRequestIntoCollections(store, request)
  }
}

export function subscribeSentRequestsToCollections(store: ApiClientStoreApi): () => void {
  let lastHistoryId = store.getState().history[0]?.id
  return store.subscribe((state) => {
    const newest = state.history[0]
    if (!newest || newest.id === lastHistoryId) return
    lastHistoryId = newest.id
    queueMicrotask(() => saveRequestIntoCollections(store, newest.requestSnapshot))
  })
}
