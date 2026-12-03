import type { HtmlLinkCandidate } from '@/core/engines/htmlArchive'

export const HTML_BUNDLE_SCAN_PROGRESS = 'HTML_BUNDLE_SCAN_PROGRESS'
export const HTML_BUNDLE_SCAN_DONE = 'HTML_BUNDLE_SCAN_DONE'

export interface HtmlBundleScanProgressMessage {
  type: typeof HTML_BUNDLE_SCAN_PROGRESS
  scanId: string
  entry: HtmlLinkCandidate
  done: number
  total: number
}

export interface HtmlBundleScanDoneMessage {
  type: typeof HTML_BUNDLE_SCAN_DONE
  scanId: string
}

export type HtmlBundleScanStreamMessage = HtmlBundleScanProgressMessage | HtmlBundleScanDoneMessage

export function isHtmlBundleScanStreamMessage(
  message: unknown,
): message is HtmlBundleScanStreamMessage {
  if (!message || typeof message !== 'object') return false
  const type = (message as { type?: string }).type
  return type === HTML_BUNDLE_SCAN_PROGRESS || type === HTML_BUNDLE_SCAN_DONE
}

export function upsertFetchedEntry(
  entries: HtmlLinkCandidate[],
  next: HtmlLinkCandidate,
): HtmlLinkCandidate[] {
  const index = entries.findIndex((entry) => entry.resolvedUrl === next.resolvedUrl)
  if (index === -1) return [...entries, next]
  const current = entries[index]
  if (current.label === next.label && current.filename === next.filename) return entries
  const copy = entries.slice()
  copy[index] = next
  return copy
}

export function visibleFetchedEntries(
  entries: HtmlLinkCandidate[],
  readyUrls: ReadonlySet<string>,
  liveUrl: string | undefined,
  scanning: boolean,
): HtmlLinkCandidate[] {
  if (!scanning) return entries
  return entries.filter(
    (entry) => readyUrls.has(entry.resolvedUrl) || entry.resolvedUrl === liveUrl,
  )
}
