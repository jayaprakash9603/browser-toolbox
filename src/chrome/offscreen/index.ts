import { base64ToBytes } from '@/core/engines/htmlArchive'
import type { ImageSaveFormat } from '@/core/imageConvert'
import { isExtensionMessage } from '@/core/messaging/types'

import { convertImageInOffscreen, releaseImageUrl } from './imageConvert'
import './netmon'
import './recorder'
import './camera'
import '@msim/offscreen/main'

const pendingParts = new Map<string, BlobPart[]>()
const blobUrls = new Map<string, string>()
const bundleCleanupTimers = new Map<string, ReturnType<typeof setTimeout>>()
const BUNDLE_TTL_MS = 10 * 60_000

function scheduleBundleCleanup(buildId: string): void {
  const previous = bundleCleanupTimers.get(buildId)
  if (previous) clearTimeout(previous)
  const timer = setTimeout(() => {
    bundleCleanupTimers.delete(buildId)
    const url = blobUrls.get(buildId)
    if (url) URL.revokeObjectURL(url)
    blobUrls.delete(buildId)
    pendingParts.delete(buildId)
  }, BUNDLE_TTL_MS)
  bundleCleanupTimers.set(buildId, timer)
}

function releaseBundle(buildId: string): void {
  const timer = bundleCleanupTimers.get(buildId)
  if (timer) clearTimeout(timer)
  bundleCleanupTimers.delete(buildId)
  const url = blobUrls.get(buildId)
  if (url) URL.revokeObjectURL(url)
  blobUrls.delete(buildId)
  pendingParts.delete(buildId)
}

chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
  if (!isExtensionMessage(raw)) return false
  switch (raw.type) {
    case 'OFFSCREEN_BUNDLE_CHUNK': {
      const parts = pendingParts.get(raw.buildId) ?? []
      parts.push(base64ToBytes(raw.base64) as BlobPart)
      pendingParts.set(raw.buildId, parts)
      scheduleBundleCleanup(raw.buildId)
      sendResponse({ ok: true, data: { parts: parts.length } })
      return false
    }
    case 'OFFSCREEN_BUNDLE_FINALIZE': {
      const blob = new Blob(pendingParts.get(raw.buildId) ?? [], { type: 'application/zip' })
      pendingParts.delete(raw.buildId)
      const url = URL.createObjectURL(blob)
      blobUrls.set(raw.buildId, url)
      scheduleBundleCleanup(raw.buildId)
      sendResponse({ ok: true, data: { url } })
      return false
    }
    case 'OFFSCREEN_ZIP_FROM_BYTES': {
      const blob = new Blob([base64ToBytes(raw.base64) as BlobPart], { type: 'application/zip' })
      const url = URL.createObjectURL(blob)
      blobUrls.set(raw.buildId, url)
      scheduleBundleCleanup(raw.buildId)
      sendResponse({ ok: true, data: { url } })
      return false
    }
    case 'OFFSCREEN_BUNDLE_RELEASE': {
      releaseBundle(raw.buildId)
      sendResponse({ ok: true, data: { released: true } })
      return false
    }
    case 'OFFSCREEN_IMAGE_CONVERT': {
      void convertImageInOffscreen(raw.base64, raw.sourceMime, raw.format as ImageSaveFormat, {
        quality: raw.quality,
        maxSize: raw.maxSize,
        background: raw.background,
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((error: unknown) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          }),
        )
      return true
    }
    case 'OFFSCREEN_IMAGE_RELEASE': {
      releaseImageUrl(raw.url)
      sendResponse({ ok: true, data: { released: true } })
      return false
    }
    default:
      return false
  }
})
