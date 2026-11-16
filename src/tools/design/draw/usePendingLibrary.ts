import { useEffect } from 'react'

import { installPendingLibrary, subscribePendingLibrary } from '@/core/draw'

export function usePendingDrawLibrary() {
  useEffect(() => {
    let live = true
    const apply = () => {
      void installPendingLibrary().catch(() => undefined)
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
