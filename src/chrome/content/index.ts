import { isExtensionMessage } from '@/core/messaging/types'

import type { HtmlBundleProgress } from '@/core/engines/htmlArchive'
import type { PageLinkMark } from '@/core/engines/linkChecker/report'

import type { InspectorAction, InspectorLabels, PageInspectorOptions } from './pageInspector/model'
import { claimWebNotesMessageOwner, hasWebNotesMessageOwner } from './webNotes/ownership'
import {
  abortHtmlBundleTitleEnrichment,
  applyFontTipShow,
  applySeoHighlight,
  articleHtmlToMarkdown,
  beginHtmlBundleTitleEnrichment,
  bytesToBase64,
  bootWebNotes,
  buildHtmlBundleInPage,
  cancelPicker,
  clearPageLinkMarks,
  clearSeoHighlight,
  clearStudioHighlights,
  collectPageLinks,
  countStudioPlaywright,
  collectPageSvgs,
  collectSeoData,
  extractReadablePage,
  getInspectorState,
  handleInspectorFrameFocus,
  handleWebNotesCommand,
  handleScraperMessage,
  hideFontTip,
  highlightStudioSelector,
  isFontInspectorActive,
  isPickerActive,
  isScraperPageMessage,
  locatePageLink,
  markPageLinks,
  runInspectorAction,
  scanDownloadableResources,
  scanHtmlBundleFromDom,
  scanImagesOnPage,
  selectionHtmlToMarkdown,
  setFontInspector,
  setInspector,
  setWireframe,
  startPicker,
  svgToJsx,
  crawlSiteForLinks,
  unmountWebNotes,
} from './handlers/lazy'

const BUNDLE_CHUNK_BYTES = 4 * 1024 * 1024
const PROGRESS_INTERVAL_MS = 120
const builtBundles = new Map<string, Uint8Array>()
const bundleCleanupTimers = new Map<string, ReturnType<typeof setTimeout>>()
const BUILT_BUNDLE_TTL_MS = 10 * 60_000
const MAX_BUILT_BUNDLES = 2
const activeBuilds = new Map<string, AbortController>()
/** Ends a crawl early and zips what it has; `activeBuilds` cancels without a ZIP. */
const crawlStops = new Map<string, AbortController>()
const linkCrawlStops = new Map<string, AbortController>()
const linkCrawlPauses = new Map<string, { current: boolean }>()

function dropBuiltBundle(buildId: string): void {
  const timer = bundleCleanupTimers.get(buildId)
  if (timer) clearTimeout(timer)
  bundleCleanupTimers.delete(buildId)
  builtBundles.delete(buildId)
}

function rememberBuiltBundle(buildId: string, bytes: Uint8Array): void {
  for (const id of builtBundles.keys()) {
    if (id !== buildId && builtBundles.size >= MAX_BUILT_BUNDLES) dropBuiltBundle(id)
    if (builtBundles.size < MAX_BUILT_BUNDLES) break
  }
  dropBuiltBundle(buildId)
  builtBundles.set(buildId, bytes)
  bundleCleanupTimers.set(
    buildId,
    setTimeout(() => dropBuiltBundle(buildId), BUILT_BUNDLE_TTL_MS),
  )
}

function throttledProgress(buildId: string) {
  let lastSent = 0
  return (progress: HtmlBundleProgress) => {
    const now = Date.now()
    const boundary = progress.done === 0 || progress.done === progress.total
    const livePhase = progress.phase === 'pages' || progress.phase === 'crawl'
    if (!boundary && !livePhase && now - lastSent < PROGRESS_INTERVAL_MS) return
    lastSent = now
    chrome.runtime
      .sendMessage({
        type: 'HTML_BUNDLE_PROGRESS',
        buildId,
        ...progress,
        current: progress.current ?? progress.crawl?.current,
      })
      .catch(() => {})
  }
}

export interface PageInfo {
  url: string
  title: string
  metaDescription: string | null
  canonical: string | null
  language: string
  charset: string
  viewport: string | null
  openGraph: Record<string, string>
  twitter: Record<string, string>
  links: { href: string; text: string; internal: boolean }[]
  images: { src: string; alt: string | null; width: number; height: number }[]
  headings: { level: number; text: string }[]
}

export interface StorageSnapshot {
  localStorage: Record<string, string>
  sessionStorage: Record<string, string>
  origin?: string
}

export type StorageWriteResult = { ok: true; snapshot: StorageSnapshot } | { ok: false; error: string }

function collectPageInfo(): PageInfo {
  const meta = (name: string) =>
    document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? null

  const openGraph: Record<string, string> = {}
  document.querySelectorAll<HTMLMetaElement>('meta[property^="og:"]').forEach((node) => {
    openGraph[node.getAttribute('property') ?? ''] = node.content
  })
  const twitter: Record<string, string> = {}
  document.querySelectorAll<HTMLMetaElement>('meta[name^="twitter:"]').forEach((node) => {
    twitter[node.getAttribute('name') ?? ''] = node.content
  })

  const origin = window.location.origin
  const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].map((anchor) => ({
    href: anchor.href,
    text: (anchor.textContent ?? '').trim().slice(0, 120),
    internal:
      anchor.href.startsWith(origin) || anchor.getAttribute('href')?.startsWith('/') === true,
  }))

  const images = [...document.querySelectorAll<HTMLImageElement>('img')].map((img) => ({
    src: img.currentSrc || img.src,
    alt: img.getAttribute('alt'),
    width: img.naturalWidth,
    height: img.naturalHeight,
  }))

  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => ({
    level: Number(heading.tagName[1]),
    text: (heading.textContent ?? '').trim().slice(0, 160),
  }))

  return {
    url: window.location.href,
    title: document.title,
    metaDescription: meta('description'),
    canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null,
    language: document.documentElement.lang || '',
    charset: document.characterSet,
    viewport: meta('viewport'),
    openGraph,
    twitter,
    links,
    images,
    headings,
  }
}

function collectStorage(): StorageSnapshot {
  const read = (getter: () => Storage): Record<string, string> => {
    const out: Record<string, string> = {}
    try {
      const storage = getter()
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index)
        if (key !== null) out[key] = storage.getItem(key) ?? ''
      }
    } catch {
      /* storage blocked on this page */
    }
    return out
  }
  return {
    localStorage: read(() => window.localStorage),
    sessionStorage: read(() => window.sessionStorage),
    origin: window.location.origin,
  }
}

function writeStorage(message: {
  area: 'local' | 'session'
  op: 'set' | 'remove' | 'clear' | 'merge'
  key?: string
  value?: string
  entries?: Record<string, string>
}): StorageWriteResult {
  try {
    const storage = message.area === 'local' ? window.localStorage : window.sessionStorage
    if (message.op === 'set' && message.key != null) storage.setItem(message.key, message.value ?? '')
    else if (message.op === 'remove' && message.key != null) storage.removeItem(message.key)
    else if (message.op === 'clear') storage.clear()
    else if (message.op === 'merge' && message.entries) {
      for (const [key, value] of Object.entries(message.entries)) storage.setItem(key, value)
    }
    return { ok: true, snapshot: collectStorage() }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'write failed' }
  }
}

function sendAsync<T>(
  sendResponse: (response?: unknown) => void,
  task: Promise<T>,
  map: (data: T) => unknown = (data) => ({ ok: true, data }),
): boolean {
  void task
    .then((data) => sendResponse(map(data)))
    .catch((error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    )
  return true
}

const contentScope = window as unknown as { __toolboxContentScript?: boolean }
const contentAlreadyInstalled = Boolean(contentScope.__toolboxContentScript)
contentScope.__toolboxContentScript = true

if (!contentAlreadyInstalled) chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
  if (!isExtensionMessage(raw)) return false
  if (isScraperPageMessage(raw.type)) {
    void handleScraperMessage(raw, sendResponse).catch((error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    )
    return true
  }
  switch (raw.type) {
    case 'CONTENT_SCRIPT_PING':
      sendResponse({ ok: true, data: { ready: true } })
      return false
    case 'PICK_ELEMENT_START':
      return sendAsync(
        sendResponse,
        startPicker().then(() => ({ active: true })),
      )
    case 'PICK_ELEMENT_CANCEL':
      return sendAsync(
        sendResponse,
        cancelPicker().then(() => ({ active: false })),
      )
    case 'SELECTOR_STUDIO_HIGHLIGHT':
      return sendAsync(
        sendResponse,
        highlightStudioSelector(raw.kind, raw.expression, raw.identityPath ?? null),
      )
    case 'SELECTOR_STUDIO_CLEAR':
      return sendAsync(
        sendResponse,
        clearStudioHighlights().then(() => ({ cleared: true })),
      )
    case 'SELECTOR_STUDIO_EVALUATE_PLAYWRIGHT':
      return sendAsync(sendResponse, countStudioPlaywright(raw.expression))
    case 'GET_PAGE_INFO':
      sendResponse({ ok: true, data: collectPageInfo() })
      return false
    case 'GET_PAGE_LINKS':
      return sendAsync(sendResponse, collectPageLinks())
    case 'CRAWL_SITE_FOR_LINKS': {
      const { crawlId, crawl, graph } = raw as {
        crawlId: string
        crawl: import('@/core/engines/htmlArchive/crawl').CrawlOptions
        graph?: import('@/core/engines/linkChecker/discover').DiscoverGraphOptions & { seedUrls?: string[] }
      }
      const stop = new AbortController()
      const pauseRef = { current: false }
      linkCrawlStops.set(crawlId, stop)
      linkCrawlPauses.set(crawlId, pauseRef)
      void crawlSiteForLinks(
        { ...crawl, ...graph },
        {
          stopSignal: stop.signal,
          pauseRef,
          onProgress: (progress) =>
            void chrome.runtime.sendMessage({ type: 'LINK_CRAWL_PROGRESS', crawlId, progress }).catch(() => {}),
          onPage: (page) => void chrome.runtime.sendMessage({ type: 'LINK_CRAWL_PAGE', crawlId, page }).catch(() => {}),
        },
      )
        .then((data) => {
          linkCrawlStops.delete(crawlId)
          linkCrawlPauses.delete(crawlId)
          sendResponse({ ok: true, data })
        })
        .catch((error: unknown) => {
          linkCrawlStops.delete(crawlId)
          linkCrawlPauses.delete(crawlId)
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : 'Could not crawl this site for links.',
          })
        })
      return true
    }
    case 'STOP_LINK_CRAWL':
      linkCrawlStops.get(raw.crawlId)?.abort()
      sendResponse({ ok: true, data: { stopping: linkCrawlStops.has(raw.crawlId) } })
      return false
    case 'PAUSE_LINK_CRAWL': {
      const pause = linkCrawlPauses.get(raw.crawlId)
      if (pause) pause.current = raw.paused
      sendResponse({ ok: true, data: { paused: pause?.current ?? false } })
      return false
    }
    case 'LOCATE_PAGE_LINK': {
      const { index, href } = raw as { index: number; href: string }
      return sendAsync(sendResponse, locatePageLink(index, href))
    }
    case 'MARK_PAGE_LINKS':
      return sendAsync(sendResponse, markPageLinks((raw as { marks: PageLinkMark[] }).marks ?? []))
    case 'CLEAR_PAGE_LINK_MARKS':
      return sendAsync(
        sendResponse,
        clearPageLinkMarks().then(() => ({ cleared: true })),
      )
    case 'GET_PAGE_SVGS':
      return sendAsync(sendResponse, collectPageSvgs())
    case 'SVG_TO_JSX':
      return sendAsync(sendResponse, svgToJsx((raw as { markup: string }).markup))
    case 'WIREFRAME_TOGGLE':
      return sendAsync(
        sendResponse,
        setWireframe((raw as { enabled: boolean }).enabled).then(() => ({
          enabled: (raw as { enabled: boolean }).enabled,
        })),
      )
    case 'FONT_INSPECTOR_GET':
      return sendAsync(
        sendResponse,
        isFontInspectorActive().then((enabled) => ({ enabled })),
      )
    case 'FONT_INSPECTOR_TOGGLE':
      return sendAsync(
        sendResponse,
        setFontInspector((raw as { enabled: boolean }).enabled).then(() => ({
          enabled: (raw as { enabled: boolean }).enabled,
        })),
      )
    case 'FONT_INSPECTOR_SHOW': {
      const payload = raw as {
        clientX: number
        clientY: number
        fontFamily: string
        fontSize: string
        fontWeight: string
        lineHeight: string
      }
      return sendAsync(
        sendResponse,
        applyFontTipShow(payload).then(() => ({ shown: true })),
      )
    }
    case 'FONT_INSPECTOR_HIDE':
      return sendAsync(
        sendResponse,
        hideFontTip().then(() => ({ hidden: true })),
      )
    case 'INSPECTOR_FRAME_FOCUS':
      return sendAsync(
        sendResponse,
        handleInspectorFrameFocus((raw as { frameId: number }).frameId, sender.frameId ?? 0).then(() => ({
          focused: (raw as { frameId: number }).frameId,
        })),
      )
    case 'PAGE_INSPECTOR_SET': {
      const { options, labels } = raw as { options: Partial<PageInspectorOptions>; labels?: Partial<InspectorLabels> }
      return sendAsync(sendResponse, setInspector(options, labels))
    }
    case 'PAGE_INSPECTOR_GET':
      return sendAsync(sendResponse, getInspectorState())
    case 'PAGE_INSPECTOR_ACTION':
      return sendAsync(sendResponse, runInspectorAction((raw as { action: InspectorAction }).action))
    case 'GET_READABLE_TEXT': {
      const scope = (raw as { scope?: 'page' | 'selection' }).scope
      return sendAsync(sendResponse, extractReadablePage(scope === 'selection' ? 'selection' : 'page'))
    }
    case 'GET_MARKDOWN_FROM_PAGE': {
      const mode = (raw as { mode: 'selection' | 'article' }).mode
      return sendAsync(
        sendResponse,
        (mode === 'selection' ? selectionHtmlToMarkdown() : articleHtmlToMarkdown()).then((markdown) => ({
          markdown,
        })),
      )
    }
    case 'GET_SEO_DATA':
      return sendAsync(sendResponse, collectSeoData())
    case 'SEO_HIGHLIGHT':
      return sendAsync(
        sendResponse,
        applySeoHighlight(raw.kind).then((count) => ({ count })),
      )
    case 'SEO_CLEAR_HIGHLIGHT':
      return sendAsync(
        sendResponse,
        clearSeoHighlight().then(() => ({ cleared: true })),
      )
    case 'SCAN_PAGE_IMAGES':
      return sendAsync(sendResponse, scanImagesOnPage())
    case 'SCAN_DOWNLOADABLE_RESOURCES': {
      const opts = raw as { includeImages?: boolean; includeMedia?: boolean }
      return sendAsync(
        sendResponse,
        scanDownloadableResources({
          includeImages: opts.includeImages,
          includeMedia: opts.includeMedia,
        }),
      )
    }
    case 'GET_STORAGE_SNAPSHOT':
      sendResponse({ ok: true, data: collectStorage() })
      return false
    case 'STORAGE_WRITE':
      sendResponse({ ok: true, data: writeStorage(raw) })
      return false
    case 'GET_SELECTED_ELEMENT':
      return sendAsync(
        sendResponse,
        isPickerActive().then((pickerActive) => ({ pickerActive })),
      )
    case 'SCAN_HTML_BUNDLE':
      void scanHtmlBundleFromDom({
        htmlOnly: raw.htmlOnly ?? true,
        sameFolderOnly: raw.sameFolderOnly ?? true,
      })
        .then((data) => {
          void beginHtmlBundleTitleEnrichment(data.scanId, data.entries)
          sendResponse({ ok: true, data })
        })
        .catch((error: unknown) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : 'Could not scan HTML links.',
          }),
        )
      return true
    case 'BUILD_HTML_BUNDLE': {
      void abortHtmlBundleTitleEnrichment()
      const { buildId } = raw
      const controller = new AbortController()
      const stop = new AbortController()
      activeBuilds.set(buildId, controller)
      crawlStops.set(buildId, stop)
      void buildHtmlBundleInPage(
        {
          includeCurrent: raw.includeCurrent,
          selectedResolvedUrls: raw.selectedResolvedUrls,
          includeAssets: raw.includeAssets,
          maxPages: raw.maxPages,
          maxBytes: raw.maxBytes,
          crawl: raw.crawl,
        },
        throttledProgress(buildId),
        controller.signal,
        stop.signal,
      )
        .then((result) => {
          if (controller.signal.aborted) return
          rememberBuiltBundle(buildId, result.zipBytes)
          return chrome.runtime.sendMessage({
            type: 'HTML_BUNDLE_READY',
            buildId,
            stats: result.stats,
            size: result.zipBytes.byteLength,
            chunkCount: Math.max(1, Math.ceil(result.zipBytes.byteLength / BUNDLE_CHUNK_BYTES)),
          })
        })
        .catch((error: unknown) =>
          chrome.runtime.sendMessage({
            type: 'HTML_BUNDLE_FAILED',
            buildId,
            error: error instanceof Error ? error.message : 'Bundle build failed.',
          }),
        )
        .catch(() => {})
        .finally(() => {
          activeBuilds.delete(buildId)
          crawlStops.delete(buildId)
        })
      sendResponse({ ok: true, data: { accepted: true } })
      return false
    }
    case 'CANCEL_HTML_BUNDLE':
      void abortHtmlBundleTitleEnrichment()
      activeBuilds.get(raw.buildId)?.abort()
      activeBuilds.delete(raw.buildId)
      crawlStops.delete(raw.buildId)
      dropBuiltBundle(raw.buildId)
      sendResponse({ ok: true, data: { cancelled: true } })
      return false
    case 'STOP_HTML_BUNDLE_CRAWL':
      crawlStops.get(raw.buildId)?.abort()
      sendResponse({ ok: true, data: { stopping: crawlStops.has(raw.buildId) } })
      return false
    case 'WEB_NOTES_PING':
      if (hasWebNotesMessageOwner(window)) return false
      claimWebNotesMessageOwner(window)
      sendResponse({ ok: true, data: { ready: true } })
      return false
    case 'WEB_NOTES_BOOT':
      if (hasWebNotesMessageOwner(window)) return false
      claimWebNotesMessageOwner(window)
      return sendAsync(
        sendResponse,
        bootWebNotes(raw.type === 'WEB_NOTES_BOOT' ? (raw.intent ?? 'boot') : 'boot').then(() => ({
          booted: true,
        })),
      )
    case 'WEB_NOTES_COMMAND':
      if (hasWebNotesMessageOwner(window)) return false
      claimWebNotesMessageOwner(window)
      return sendAsync(
        sendResponse,
        handleWebNotesCommand(
          raw.type === 'WEB_NOTES_COMMAND' ? raw.intent : 'boot',
          raw.type === 'WEB_NOTES_COMMAND' ? raw.click : undefined,
          raw.type === 'WEB_NOTES_COMMAND' ? raw.selectionText : undefined,
        ).then(() => ({ handled: true })),
      )
    case 'WEB_NOTES_UNMOUNT':
      if (hasWebNotesMessageOwner(window)) return false
      claimWebNotesMessageOwner(window)
      return sendAsync(
        sendResponse,
        unmountWebNotes().then(() => ({ unmounted: true })),
      )
    case 'READ_HTML_BUNDLE_CHUNK': {
      const bytes = builtBundles.get(raw.buildId)
      if (!bytes) {
        sendResponse({ ok: false, error: 'Bundle expired. Download again.' })
        return false
      }
      const start = raw.index * BUNDLE_CHUNK_BYTES
      const chunk = bytes.subarray(start, start + BUNDLE_CHUNK_BYTES)
      const last = start + BUNDLE_CHUNK_BYTES >= bytes.byteLength
      if (last) dropBuiltBundle(raw.buildId)
      return sendAsync(
        sendResponse,
        bytesToBase64(chunk).then((base64) => ({ base64 })),
      )
    }
    default:
      return false
  }
})

export {}
