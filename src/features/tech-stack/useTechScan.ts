import { useCallback, useEffect, useRef, useState } from 'react'

import type { TechScan } from '@/core/engines/techStack/types'
import { onSiteAccessChanged } from '@/core/permissions/siteAccess'
import { pageLoadErrorKey } from '@/tools/seo/pageDataClient'

import { requestDeepScanPermissions } from './deepScanClient'
import { deepScanActiveTabTech, fetchHeadersForActiveTab, resolveTechScanTarget, scanActiveTabTech } from './scanClient'

export type TechScanState =
  | { status: 'loading'; scan: TechScan | null; documentKey: string | null }
  | { status: 'ready'; scan: TechScan; documentKey: string }
  | { status: 'error'; scan: TechScan | null; errorKey: string; documentKey: string | null }

interface Settled {
  round: number
  documentKey: string | null
  scan: TechScan | null
  errorKey: string | null
}

export function useTechScan(): {
  state: TechScanState
  rescan: () => void
  checkHeaders: () => Promise<void>
  headersBusy: boolean
  deepScan: () => Promise<void>
  deepScanBusy: boolean
} {
  const [round, setRound] = useState(0)
  const [headersBusy, setHeadersBusy] = useState(false)
  const [deepScanBusy, setDeepScanBusy] = useState(false)
  const [settled, setSettled] = useState<Settled | null>(null)
  const preserveScanRef = useRef(false)

  useEffect(() => {
    let live = true
    const preservePrevious = preserveScanRef.current
    preserveScanRef.current = false

    void (async () => {
      const target = await resolveTechScanTarget()
      const expectedKey = target.ok ? target.target.documentKey : null

      if (!live) return

      if (!target.ok) {
        setSettled({ round, documentKey: expectedKey, scan: null, errorKey: pageLoadErrorKey(target.code) })
        return
      }

      if (!preservePrevious) {
        setSettled({ round, documentKey: expectedKey, scan: null, errorKey: null })
      }

      const result = await scanActiveTabTech({ preserveDocumentKey: preservePrevious ? expectedKey : null })
      if (!live) return
      if (result.documentKey && expectedKey && result.documentKey !== expectedKey) return

      setSettled((previous) => {
        if (result.ok) {
          return { round, documentKey: result.documentKey ?? expectedKey, scan: result.data, errorKey: null }
        }
        const keepScan = preservePrevious ? previous?.scan ?? null : null
        return {
          round,
          documentKey: result.documentKey ?? expectedKey,
          scan: keepScan,
          errorKey: pageLoadErrorKey(result.code),
        }
      })
    })()

    return () => {
      live = false
    }
  }, [round])

  useEffect(() => {
    const rescan = () => {
      preserveScanRef.current = false
      setRound((current) => current + 1)
    }
    const onTabUpdated = (_tabId: number, info: { status?: string }, tab: chrome.tabs.Tab) => {
      if (info.status === 'complete' && tab.active) rescan()
    }
    chrome.tabs.onActivated.addListener(rescan)
    chrome.tabs.onUpdated.addListener(onTabUpdated)
    const stopWatchingAccess = onSiteAccessChanged(rescan)
    return () => {
      chrome.tabs.onActivated.removeListener(rescan)
      chrome.tabs.onUpdated.removeListener(onTabUpdated)
      stopWatchingAccess()
    }
  }, [])

  const scan = settled?.scan ?? null
  const documentKey = settled?.documentKey ?? null
  let state: TechScanState = { status: 'loading', scan, documentKey }
  if (settled?.round === round) {
    state = settled.errorKey
      ? { status: 'error', scan, errorKey: settled.errorKey, documentKey }
      : { status: 'ready', scan: settled.scan!, documentKey: settled.documentKey! }
  }

  const rescan = useCallback(() => {
    preserveScanRef.current = true
    setRound((current) => current + 1)
  }, [])

  const checkHeaders = useCallback(async () => {
    const snapshot = settled
    if (!snapshot?.scan || snapshot.errorKey) return
    setHeadersBusy(true)
    try {
      const result = await fetchHeadersForActiveTab(snapshot.scan)
      if (!result.ok || !result.data) return
      setSettled((previous) =>
        previous
          ? { ...previous, scan: result.data!, errorKey: null }
          : {
              round,
              documentKey: result.documentKey ?? result.data!.documentKey,
              scan: result.data,
              errorKey: null,
            },
      )
    } finally {
      setHeadersBusy(false)
    }
  }, [round, settled])

  const deepScan = useCallback(async () => {
    const snapshot = settled
    if (!snapshot?.scan || snapshot.errorKey) return
    setDeepScanBusy(true)
    try {
      const granted = await requestDeepScanPermissions()
      if (!granted) return
      const result = await deepScanActiveTabTech(snapshot.scan)
      if (!result.ok || !result.data) return
      setSettled((previous) =>
        previous
          ? { ...previous, scan: result.data!, errorKey: null }
          : {
              round,
              documentKey: result.documentKey ?? result.data!.documentKey,
              scan: result.data,
              errorKey: null,
            },
      )
    } finally {
      setDeepScanBusy(false)
    }
  }, [round, settled])

  return { state, rescan, checkHeaders, headersBusy, deepScan, deepScanBusy }
}