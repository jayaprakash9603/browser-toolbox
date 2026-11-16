import { useEffect, useRef } from 'react'

import { installPendingLibrary, subscribePendingLibrary, type InstalledDrawLibrary } from '@/core/draw'

export type { InstalledDrawLibrary }

export function usePendingDrawLibrary(onInstalled?: (result: InstalledDrawLibrary) => void) {
  const onInstalledRef = useRef(onInstalled)
  onInstalledRef.current = onInstalled

  useEffect(() => {
    let live = true
    const apply = () => {
      void installPendingLibrary()
        .then((result) => {
          if (live && result) onInstalledRef.current?.(result)
        })
        .catch(() => undefined)
    }
    apply()
    const unsubscribe = subscribePendingLibrary(() => {
      if (live) apply()
    })
    return () => {
      live = false
      unsubscribe()
    }
  }, [])
}
