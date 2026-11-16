import { useCallback, useEffect, useState } from 'react'

import {
  readPageDrawSeeThrough,
  subscribePageDrawSeeThrough,
  writePageDrawSeeThrough,
} from '@/core/draw/pageDrawSettings'

export function usePageDrawSeeThrough() {
  const [seeThrough, setSeeThrough] = useState(false)

  useEffect(() => {
    let live = true
    void readPageDrawSeeThrough().then((value) => {
      if (live) setSeeThrough(value)
    })
    const unsubscribe = subscribePageDrawSeeThrough((value) => {
      if (live) setSeeThrough(value)
    })
    return () => {
      live = false
      unsubscribe()
    }
  }, [])

  const update = useCallback(async (value: boolean) => {
    setSeeThrough(value)
    await writePageDrawSeeThrough(value)
  }, [])

  return [seeThrough, update] as const
}
