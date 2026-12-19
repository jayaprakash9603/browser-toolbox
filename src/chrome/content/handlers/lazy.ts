import type { ExtensionMessage } from '@/core/messaging/types'
import type { PageLinkMark } from '@/core/engines/linkChecker/report'
import type { DiscoverGraphOptions, DiscoverHooks } from '@/core/engines/linkChecker/discover'
import type { HtmlBundleProgress } from '@/core/engines/htmlArchive'
import type { WebNoteIntent } from '@/core/webNotes'
import type {
  BuildHtmlBundleRequest,
  ScanHtmlBundleResult,
} from '../htmlBundle'
import type { InspectorAction, InspectorLabels, PageInspectorOptions } from '../pageInspector/model'

export async function bytesToBase64(bytes: Uint8Array): Promise<string> {
  const { bytesToBase64: encode } = await import('@/core/engines/htmlArchive')
  return encode(bytes)
}

export function isScraperPageMessage(type: string): boolean {
  return type.startsWith('SCRAPER_') && !type.startsWith('SCRAPER_JOB_')
}

export async function handleScraperMessage(
  raw: ExtensionMessage,
  sendResponse: (response: { ok: true; data: unknown } | { ok: false; error: string }) => void,
): Promise<boolean | void> {
  const { handleScraperMessage: handle } = await import('../scraper/handlers')
  return handle(raw, sendResponse)
}

export async function startPicker(): Promise<void> {
  const { startPicker: start } = await import('../elementPicker')
  start()
}

export async function cancelPicker(): Promise<void> {
  const { cancelPicker: cancel } = await import('../elementPicker')
  cancel()
}

export async function isPickerActive(): Promise<boolean> {
  const { isPickerActive: active } = await import('../elementPicker')
  return active()
}

export async function highlightStudioSelector(
  kind: Parameters<(typeof import('../selectorStudioHighlight'))['highlightStudioSelector']>[0],
  expression: string,
  identityPath: string | null,
): Promise<ReturnType<(typeof import('../selectorStudioHighlight'))['highlightStudioSelector']>> {
  const { highlightStudioSelector: highlight } = await import('../selectorStudioHighlight')
  return highlight(kind, expression, identityPath)
}

export async function clearStudioHighlights(): Promise<void> {
  const { clearStudioHighlights: clear } = await import('../selectorStudioHighlight')
  clear()
}

export async function countStudioPlaywright(expression: string) {
  const { countPlaywrightMatches: count } = await import('@letxpath/playwrightMatch')
  return count(expression)
}

export async function scanHtmlBundleFromDom(options: {
  htmlOnly: boolean
  sameFolderOnly: boolean
}): Promise<ScanHtmlBundleResult> {
  const { scanHtmlBundleFromDom: scan } = await import('../htmlBundle')
  return scan(options)
}

export async function beginHtmlBundleTitleEnrichment(
  scanId: string,
  entries: ScanHtmlBundleResult['entries'],
): Promise<void> {
  const { beginHtmlBundleTitleEnrichment: begin } = await import('../htmlBundle')
  begin(scanId, entries)
}

export async function abortHtmlBundleTitleEnrichment(): Promise<void> {
  const { abortHtmlBundleTitleEnrichment: abort } = await import('../htmlBundle')
  abort()
}

export async function buildHtmlBundleInPage(
  request: BuildHtmlBundleRequest,
  onProgress: (progress: HtmlBundleProgress) => void,
  signal: AbortSignal,
  stopSignal: AbortSignal,
) {
  const { buildHtmlBundleInPage: build } = await import('../htmlBundle')
  return build(request, onProgress, signal, stopSignal)
}

export async function crawlSiteForLinks(
  input: DiscoverGraphOptions & { seedUrls?: string[] },
  hooks: DiscoverHooks,
) {
  const { crawlSiteForLinks: crawl } = await import('../linkCheckerCrawl')
  return crawl(input, hooks)
}

export async function collectPageLinks() {
  const { collectPageLinks: collect } = await import('../collectors/links')
  return collect()
}

export async function locatePageLink(index: number, href: string) {
  const { locatePageLink: locate } = await import('../collectors/links')
  return locate(index, href)
}

export async function markPageLinks(marks: PageLinkMark[]) {
  const { markPageLinks: mark } = await import('../collectors/linkMarks')
  return mark(marks)
}

export async function clearPageLinkMarks(): Promise<void> {
  const { clearPageLinkMarks: clear } = await import('../collectors/linkMarks')
  clear()
}

export async function collectPageSvgs() {
  const { collectPageSvgs: collect } = await import('../collectors/svgs')
  return collect()
}

export async function svgToJsx(markup: string) {
  const { svgToJsx: convert } = await import('../collectors/svgs')
  return convert(markup)
}

export async function setWireframe(enabled: boolean): Promise<void> {
  const { setWireframe: set } = await import('../designModes')
  set(enabled)
}

export async function isFontInspectorActive(): Promise<boolean> {
  const { isFontInspectorActive: active } = await import('../designModes')
  return active()
}

export async function setFontInspector(enabled: boolean): Promise<void> {
  const { setFontInspector: set } = await import('../designModes')
  set(enabled)
}

export async function applyFontTipShow(payload: Parameters<(typeof import('../designModes'))['applyFontTipShow']>[0]) {
  const { applyFontTipShow: show } = await import('../designModes')
  show(payload)
}

export async function hideFontTip(): Promise<void> {
  const { hideFontTip: hide } = await import('../designModes')
  hide()
}

export async function handleInspectorFrameFocus(frameId: number, sourceFrameId: number): Promise<void> {
  const { handleInspectorFrameFocus: handle } = await import('../inspectorFrameFocus')
  handle(frameId, sourceFrameId)
}

export async function setInspector(
  options: Partial<PageInspectorOptions>,
  labels?: Partial<InspectorLabels>,
) {
  const { setInspector: set } = await import('../pageInspector/inspector')
  return set(options, labels)
}

export async function getInspectorState() {
  const { getInspectorState: get } = await import('../pageInspector/inspector')
  return get()
}

export async function runInspectorAction(action: InspectorAction) {
  const { runInspectorAction: run } = await import('../pageInspector/inspector')
  return run(action)
}

export async function extractReadablePage(scope: 'page' | 'selection') {
  const { extractReadablePage: extract, extractSelection } = await import('@/core/text/readablePage')
  return scope === 'selection' ? extractSelection(document) : extract(document)
}

export async function articleHtmlToMarkdown(): Promise<string> {
  const { articleHtmlToMarkdown: convert } = await import('@/core/text/htmlToMarkdown')
  return convert()
}

export async function selectionHtmlToMarkdown(): Promise<string> {
  const { selectionHtmlToMarkdown: convert } = await import('@/core/text/htmlToMarkdown')
  return convert() ?? ''
}

export async function collectSeoData() {
  const { collectSeoData: collect } = await import('../seoCollect')
  return collect()
}

export async function applySeoHighlight(kind: Parameters<(typeof import('../seoHighlight'))['applySeoHighlight']>[0]) {
  const { applySeoHighlight: apply } = await import('../seoHighlight')
  return apply(kind)
}

export async function clearSeoHighlight(): Promise<void> {
  const { clearSeoHighlight: clear } = await import('../seoHighlight')
  clear()
}

export async function bootWebNotes(intent: WebNoteIntent = 'boot'): Promise<void> {
  const { bootWebNotes: boot } = await import('../webNotes/runtime')
  await boot(intent)
}

export async function handleWebNotesCommand(
  intent: WebNoteIntent,
  click?: { x: number; y: number },
  selectionText?: string,
): Promise<void> {
  const { handleWebNotesCommand: handle } = await import('../webNotes/runtime')
  await handle(intent, click, selectionText)
}

export async function unmountWebNotes(): Promise<void> {
  const { unmountWebNotes: unmount } = await import('../webNotes/runtime')
  unmount()
}

export async function scanImagesOnPage() {
  const { scanImagesOnPage: scan } = await import('../scanImages')
  return scan()
}

export async function scanDownloadableResources(options: {
  includeImages?: boolean
  includeMedia?: boolean
}) {
  const { scanDownloadableResources: scan } = await import('../collectors/downloadable')
  return scan(options)
}
