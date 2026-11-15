import { useEffect } from 'react'

import { addClipboardCapture } from '@/core/clipboard'
import { extractImagesFromCopiedText } from '@/core/clipboard/clipboardImage'
import { readCopySelection } from '@/core/clipboard/readCopySelection'

function fileFromClipboard(data: DataTransfer | null): File | null {
  if (!data) return null
  for (const item of Array.from(data.items ?? [])) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) return file
    }
  }
  for (const file of Array.from(data.files ?? [])) {
    if (file.type.startsWith('image/')) return file
  }
  return null
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Records copies while the Clipboard Manager is on screen.
 * Page copies arrive through the content script (no polling). Copies made inside
 * the panel are read from the selection here, because the async clipboard read
 * stalls for seconds when the side panel is not focused.
 */
export function useClipboardWatcher(active = true): void {
  useEffect(() => {
    if (!active) return

    void chrome.runtime
      .sendMessage({ type: 'CLIPBOARD_WATCH', active: true })
      .catch(() => undefined)

    const onEdit = (event: ClipboardEvent) => {
      const custom = event.clipboardData?.getData('text/plain')
      const html = event.clipboardData?.getData('text/html') ?? ''
      const text = custom || (event.defaultPrevented ? '' : readCopySelection(document))
      const extracted = extractImagesFromCopiedText(html || text)
      const file = fileFromClipboard(event.clipboardData ?? null)
      if (file) {
        void blobToDataUrl(file).then((dataUrl) => {
          if (!dataUrl) {
            void addClipboardCapture({ text, image: extracted.image, imageUrls: extracted.imageUrls })
            return
          }
          void addClipboardCapture({
            text,
            image: { mime: file.type || 'image/png', dataUrl },
            imageUrls: extracted.imageUrls,
          })
        })
        return
      }
      if (!text.trim() && !extracted.image && extracted.imageUrls.length === 0) return
      void addClipboardCapture({ text, image: extracted.image, imageUrls: extracted.imageUrls })
    }
    document.addEventListener('copy', onEdit)
    document.addEventListener('cut', onEdit)

    return () => {
      document.removeEventListener('copy', onEdit)
      document.removeEventListener('cut', onEdit)
      void chrome.runtime
        .sendMessage({ type: 'CLIPBOARD_WATCH', active: false })
        .catch(() => undefined)
    }
  }, [active])
}
