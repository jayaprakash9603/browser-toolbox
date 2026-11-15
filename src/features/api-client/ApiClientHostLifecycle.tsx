import { useEffect, useRef } from 'react'
import {
  consumePendingHistoryEntry,
  registerExtensionHistoryListener,
  registerPendingHistoryListener,
  useApiClientStoreApi,
} from 'postman-lite'

import { TOOLBOX_THEME_ID } from '@/features/api-client/build-api-client-theme'
import {
  apiClientWorkspaceSnapshot,
  flushApiClientState,
} from '@/features/api-client/apiClientStorage'
import {
  backfillCollectionsFromHistory,
  subscribeSentRequestsToCollections,
} from '@/features/api-client/persistSentWorkspace'
import { dispatchToolboxRestoreTheme } from '@/features/api-client/themeEvents'
import { useApiClientDialogPortalTheme } from '@/features/api-client/useApiClientDialogPortalTheme'

function cleanupHostDocument() {
  const root = document.documentElement
  delete root.dataset.apiClientTheme
  delete root.dataset.themePreview
  dispatchToolboxRestoreTheme()
}

export function ApiClientHostLifecycle() {
  const storeApi = useApiClientStoreApi()
  useApiClientDialogPortalTheme()
  const backfilled = useRef(false)

  useEffect(() => {
    document.documentElement.dataset.browserToolboxApiClient = 'open'
    registerExtensionHistoryListener()
    const stopPendingHistory = registerPendingHistoryListener()
    void consumePendingHistoryEntry()
    const stopSentSync = subscribeSentRequestsToCollections(storeApi)
    const stopHydrate = storeApi.subscribe((state) => {
      if (!state.hydrated || backfilled.current) return
      backfilled.current = true
      backfillCollectionsFromHistory(storeApi)
    })
    if (storeApi.getState().hydrated) {
      backfilled.current = true
      backfillCollectionsFromHistory(storeApi)
    }
    return () => {
      stopSentSync()
      stopHydrate()
      stopPendingHistory()
      const snapshot = storeApi.getState()
      if (snapshot.openTabs.some((tab) => tab.sending)) snapshot.cancelActiveRequest()
      if (snapshot.hydrated) {
        void flushApiClientState(apiClientWorkspaceSnapshot(snapshot))
      }
      delete document.documentElement.dataset.browserToolboxApiClient
      cleanupHostDocument()
    }
  }, [storeApi])

  return null
}

export function useToolboxApiClientAppearanceSync(themeMode: 'light' | 'dark' | 'system') {
  return { darkMode: themeMode, themeId: TOOLBOX_THEME_ID }
}
