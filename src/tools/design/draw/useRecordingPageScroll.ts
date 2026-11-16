import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useCallback, useEffect, useRef } from 'react'

import { PAGE_DRAW_HOST_MESSAGE, postToPageDrawHost } from './pageDrawHost'
import {
  camerasMatchPageScroll,
  isPagePinWheelTarget,
  pageScrollToExcalidrawCamera,
  type PageScrollOffset,
} from './pageScrollCamera'

export function useRecordingPageScroll({
  enabled,
  lockWheelZoom,
  api,
}: {
  enabled: boolean
  lockWheelZoom: boolean
  api: ExcalidrawImperativeAPI | null
}) {
  const scrollRef = useRef<PageScrollOffset>({ left: 0, top: 0 })
  const enabledRef = useRef(enabled)
  const lockWheelZoomRef = useRef(lockWheelZoom)
  const apiRef = useRef(api)
  const lockingRef = useRef(false)
  enabledRef.current = enabled
  lockWheelZoomRef.current = lockWheelZoom
  apiRef.current = api

  const applyCamera = useCallback((left: number, top: number) => {
    scrollRef.current = { left, top }
    if (!enabledRef.current) return
    const nextApi = apiRef.current
    if (!nextApi || lockingRef.current) return
    const scroll = { left, top }
    if (camerasMatchPageScroll(nextApi.getAppState(), scroll)) return
    const want = pageScrollToExcalidrawCamera(scroll)
    lockingRef.current = true
    nextApi.updateScene({ appState: { scrollX: want.scrollX, scrollY: want.scrollY } })
    queueMicrotask(() => {
      lockingRef.current = false
    })
  }, [])

  const snapCamera = useCallback((camera: { scrollX: number; scrollY: number }) => {
    if (!enabledRef.current || lockingRef.current) return
    const nextApi = apiRef.current
    if (!nextApi) return
    if (camerasMatchPageScroll(camera, scrollRef.current)) return
    const want = pageScrollToExcalidrawCamera(scrollRef.current)
    lockingRef.current = true
    nextApi.updateScene({ appState: { scrollX: want.scrollX, scrollY: want.scrollY } })
    queueMicrotask(() => {
      lockingRef.current = false
    })
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; action?: string; left?: number; top?: number } | null
      if (!data || data.source !== PAGE_DRAW_HOST_MESSAGE || data.action !== 'pageScroll') return
      applyCamera(Number(data.left) || 0, Number(data.top) || 0)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [applyCamera])

  useEffect(() => {
    if (!enabled || !api) return
    postToPageDrawHost('requestScroll')
  }, [enabled, api])

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (lockWheelZoomRef.current && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (!enabledRef.current) return
      if (!isPagePinWheelTarget(event.target)) return
      event.preventDefault()
      event.stopPropagation()
      postToPageDrawHost('scrollBy', {
        dx: event.deltaX,
        dy: event.deltaY,
        deltaMode: event.deltaMode,
      })
    }
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => window.removeEventListener('wheel', onWheel, { capture: true })
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!enabledRef.current) return
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const state = apiRef.current?.getAppState()
      if (state?.editingTextElement || state?.openDialog) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return
      }
      const pageH = window.innerHeight * 0.9
      if (event.key === 'Home') {
        event.preventDefault()
        postToPageDrawHost('scrollTo', { left: 0, top: 0 })
        return
      }
      if (event.key === 'End') {
        event.preventDefault()
        postToPageDrawHost('scrollTo', { top: 1e12 })
        return
      }
      let dy = 0
      if (event.key === 'PageDown') dy = pageH
      else if (event.key === 'PageUp') dy = -pageH
      else if (event.key === ' ') dy = event.shiftKey ? -pageH : pageH
      else return
      event.preventDefault()
      postToPageDrawHost('scrollBy', { dx: 0, dy, deltaMode: 0 })
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return { snapCamera }
}
