import { useCallback, useEffect, useRef } from 'react'

import {
  HTML_BUNDLE_SCAN_DONE,
  isHtmlBundleScanStreamMessage,
  type HtmlBundleScanProgressMessage,
} from './scan-messages'

interface ScanStreamHandlers {
  onProgress: (message: HtmlBundleScanProgressMessage) => void
  onDone: (scanId: string) => void
}

export function useHtmlBundleScanStream(handlers: ScanStreamHandlers) {
  const scanIdRef = useRef<string | null>(null)
  const bufferRef = useRef<HtmlBundleScanProgressMessage[]>([])
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const onMessage = (message: unknown) => {
      if (!isHtmlBundleScanStreamMessage(message)) return
      if (message.type === HTML_BUNDLE_SCAN_DONE) {
        if (message.scanId === scanIdRef.current) handlersRef.current.onDone(message.scanId)
        return
      }
      if (message.scanId === scanIdRef.current) {
        handlersRef.current.onProgress(message)
        return
      }
      bufferRef.current.push(message)
    }
    chrome.runtime?.onMessage?.addListener(onMessage)
    return () => chrome.runtime?.onMessage?.removeListener(onMessage)
  }, [])

  const attachScan = useCallback((scanId: string) => {
    scanIdRef.current = scanId
    const pending = bufferRef.current.filter((item) => item.scanId === scanId)
    bufferRef.current = []
    for (const item of pending) handlersRef.current.onProgress(item)
  }, [])

  return { attachScan }
}
