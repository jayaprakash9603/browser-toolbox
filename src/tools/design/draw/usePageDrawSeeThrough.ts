import { useCallback, useEffect, useState } from 'react'

import {
  readDrawDottedCanvas,
  readPageDrawMovableToolbar,
  readPageDrawSeeThrough,
  subscribeDrawDottedCanvas,
  subscribePageDrawMovableToolbar,
  subscribePageDrawSeeThrough,
  writeDrawDottedCanvas,
  writePageDrawMovableToolbar,
  writePageDrawSeeThrough,
} from '@/core/draw/pageDrawSettings'

function overlayUrlSeeThrough(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return params.get('seeThrough') === '1' || params.get('recording') === '1'
}

function usePageDrawFlag(
  read: () => Promise<boolean>,
  write: (value: boolean) => Promise<void>,
  subscribe: (onChange: (value: boolean) => void) => () => void,
  initial = false,
) {
  const [value, setValue] = useState(initial)

  useEffect(() => {
    let live = true
    void read().then((next) => {
      if (live) setValue(next)
    })
    const unsubscribe = subscribe((next) => {
      if (live) setValue(next)
    })
    return () => {
      live = false
      unsubscribe()
    }
  }, [read, subscribe, write])

  const update = useCallback(
    async (next: boolean) => {
      setValue(next)
      await write(next)
    },
    [write],
  )

  return [value, update] as const
}

export function usePageDrawSeeThrough() {
  return usePageDrawFlag(
    readPageDrawSeeThrough,
    writePageDrawSeeThrough,
    subscribePageDrawSeeThrough,
    overlayUrlSeeThrough(),
  )
}

export function usePageDrawMovableToolbar() {
  return usePageDrawFlag(
    readPageDrawMovableToolbar,
    writePageDrawMovableToolbar,
    subscribePageDrawMovableToolbar,
  )
}

export function useDrawDottedCanvas() {
  return usePageDrawFlag(readDrawDottedCanvas, writeDrawDottedCanvas, subscribeDrawDottedCanvas)
}
