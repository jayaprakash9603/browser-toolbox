import {
  classifyTabUrl,
  getActiveBrowserTab,
  isFileUrlTab,
} from '@/chrome/contentScriptClient'
import { collectLookups, detectTechnologies, DETECTION_ENGINE_VERSION } from '@/core/engines/techStack/detect'
import type { DeepScanSource, JsProbeStatus, PageSignals, TechScan } from '@/core/engines/techStack/types'
import type { PageLoadResult } from '@/tools/seo/pageDataClient'

import { fetchExternalScriptBodies, fetchHttpOnlyCookieNames } from './deepScanClient'
import { collectDomSignals, collectJsValues, fetchAllowlistedResponseHeaders, fetchRobotsText } from './inPage'
import { documentKeyForTab } from './scanTarget'

const SCAN_TIMEOUT_MS = 8000

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Scan timed out')), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function jsProbeStatus(paths: string[], found: Record<string, string>): JsProbeStatus {
  if (paths.length === 0) return 'available'
  const hits = paths.filter((path) => path in found).length
  if (hits === 0) return 'unavailable'
  if (hits < paths.length) return 'partial'
  return 'available'
}

export interface TechScanTarget {
  documentKey: string
  tabId: number
  url: string
}

type ScanErrorCode = Extract<PageLoadResult<TechScan>, { ok: false }>['code']

export async function resolveTechScanTarget(): Promise<
  { ok: true; target: TechScanTarget } | { ok: false; code: ScanErrorCode }
> {
  const tab = await getActiveBrowserTab()
  if (tab?.id == null) return { ok: false, code: 'NO_TAB' }
  const restriction = classifyTabUrl(tab.url)
  if (restriction) return { ok: false, code: restriction }
  const documentKey = documentKeyForTab(tab)
  if (!documentKey || !tab.url) return { ok: false, code: 'NO_TAB' }
  return { ok: true, target: { documentKey, tabId: tab.id, url: tab.url } }
}

function assembleScan(
  target: TechScanTarget,
  domScan: Awaited<ReturnType<typeof collectDomSignals>>,
  jsValues: Record<string, string>,
  jsPaths: string[],
  started: number,
  headerPatch?: { headers: Record<string, string>; available: boolean },
  prior?: TechScan | null,
  deepPatch?: { cookies: string[]; scriptBodyText: string; robotsText: string },
): TechScan {
  const headers = headerPatch?.headers ?? prior?.headers ?? {}
  const headerSource = headerPatch ? 'fetch' : prior?.headerSource ?? 'none'
  const headersAvailable = headerPatch ? headerPatch.available : prior?.headersAvailable ?? false

  const cookieSet = new Set(domScan.signals.cookies)
  for (const name of deepPatch?.cookies ?? []) cookieSet.add(name)

  const signals: PageSignals = {
    ...domScan.signals,
    url: target.url,
    jsValues,
    cookies: [...cookieSet],
    xhrHosts: domScan.signals.xhrHosts ?? [],
    htmlComments: domScan.signals.htmlComments ?? '',
    scriptBodyText: deepPatch?.scriptBodyText,
    robotsText: deepPatch?.robotsText,
  }

  return {
    url: target.url,
    documentKey: target.documentKey,
    scannedAt: new Date().toISOString(),
    hits: detectTechnologies(signals),
    facts: domScan.facts,
    headers,
    protocol: signals.protocol,
    durationMs: Math.round(performance.now() - started),
    headersAvailable,
    headerSource,
    jsProbeStatus: jsProbeStatus(jsPaths, jsValues),
    deepScanSource: (deepPatch ? 'deep' : prior?.deepScanSource ?? 'none') as DeepScanSource,
    engineVersion: DETECTION_ENGINE_VERSION,
  }
}

export async function deepScanActiveTabTech(
  baseScan: TechScan,
): Promise<PageLoadResult<TechScan> & { documentKey?: string }> {
  const resolved = await resolveTechScanTarget()
  if (!resolved.ok) return { ok: false, code: resolved.code }
  const { target } = resolved
  if (target.documentKey !== baseScan.documentKey) {
    return { ok: false, code: 'INJECT_FAILED', documentKey: target.documentKey, message: 'Document changed' }
  }

  const { jsPaths, selectors } = collectLookups()
  const started = performance.now()
  try {
    const [dom, main, robotsResult] = await withTimeout(
      Promise.all([
        chrome.scripting.executeScript({ target: { tabId: target.tabId }, func: collectDomSignals, args: [selectors] }),
        chrome.scripting
          .executeScript({ target: { tabId: target.tabId }, world: 'MAIN', func: collectJsValues, args: [jsPaths] })
          .catch(() => []),
        chrome.scripting.executeScript({ target: { tabId: target.tabId }, func: fetchRobotsText }),
      ]),
      SCAN_TIMEOUT_MS,
    )
    const domScan = dom[0]?.result
    if (!domScan) return { ok: false, code: 'CONTENT_SCRIPT_UNAVAILABLE', documentKey: target.documentKey }
    const jsValues = main[0]?.result ?? {}
    const robotsText = robotsResult[0]?.result ?? ''
    const httpOnly = await fetchHttpOnlyCookieNames(target.url)
    const scriptBodyText = await fetchExternalScriptBodies(
      domScan.signals.scripts.filter((url) => /^https?:/i.test(url)),
    )
    const scan = assembleScan(
      target,
      domScan,
      jsValues,
      jsPaths,
      started,
      undefined,
      baseScan,
      { cookies: httpOnly, scriptBodyText, robotsText },
    )
    return { ok: true, data: scan, tabId: target.tabId, tabUrl: target.url, documentKey: target.documentKey }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, code: 'INJECT_FAILED', message, documentKey: target.documentKey }
  }
}

export async function scanActiveTabTech(options?: {
  preserveDocumentKey?: string | null
}): Promise<PageLoadResult<TechScan> & { documentKey?: string }> {
  const resolved = await resolveTechScanTarget()
  if (!resolved.ok) return { ok: false, code: resolved.code }

  const { target } = resolved
  const { jsPaths, selectors } = collectLookups()
  const injectTarget = { tabId: target.tabId }
  const started = performance.now()

  try {
    const [dom, main] = await withTimeout(
      Promise.all([
        chrome.scripting.executeScript({ target: injectTarget, func: collectDomSignals, args: [selectors] }),
        chrome.scripting
          .executeScript({ target: injectTarget, world: 'MAIN', func: collectJsValues, args: [jsPaths] })
          .catch(() => []),
      ]),
      SCAN_TIMEOUT_MS,
    )
    const domScan = dom[0]?.result
    if (!domScan) return { ok: false, code: 'CONTENT_SCRIPT_UNAVAILABLE', documentKey: target.documentKey }

    const jsValues = main[0]?.result ?? {}
    const scan = assembleScan(target, domScan, jsValues, jsPaths, started)

    if (options?.preserveDocumentKey && options.preserveDocumentKey !== target.documentKey) {
      return { ok: false, code: 'INJECT_FAILED', documentKey: target.documentKey, message: 'Document changed' }
    }

    return { ok: true, data: scan, tabId: target.tabId, tabUrl: target.url, documentKey: target.documentKey }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      code: isFileUrlTab(target.url) ? 'FILE_URL_ACCESS' : 'INJECT_FAILED',
      message,
      documentKey: target.documentKey,
    }
  }
}

export async function fetchHeadersForActiveTab(
  baseScan: TechScan,
): Promise<PageLoadResult<TechScan> & { documentKey?: string }> {
  const resolved = await resolveTechScanTarget()
  if (!resolved.ok) return { ok: false, code: resolved.code }
  const { target } = resolved
  if (target.documentKey !== baseScan.documentKey) {
    return { ok: false, code: 'INJECT_FAILED', documentKey: target.documentKey, message: 'Document changed' }
  }
  if (classifyTabUrl(target.url) || target.url.startsWith('file:')) {
    return { ok: false, code: 'RESTRICTED_PAGE', documentKey: target.documentKey }
  }

  const { jsPaths, selectors } = collectLookups()
  const started = performance.now()
  try {
    const [dom, main, headerResult] = await withTimeout(
      Promise.all([
        chrome.scripting.executeScript({ target: { tabId: target.tabId }, func: collectDomSignals, args: [selectors] }),
        chrome.scripting
          .executeScript({ target: { tabId: target.tabId }, world: 'MAIN', func: collectJsValues, args: [jsPaths] })
          .catch(() => []),
        chrome.scripting.executeScript({ target: { tabId: target.tabId }, func: fetchAllowlistedResponseHeaders }),
      ]),
      SCAN_TIMEOUT_MS,
    )
    const domScan = dom[0]?.result
    const headerScan = headerResult[0]?.result
    if (!domScan || !headerScan) {
      return { ok: false, code: 'CONTENT_SCRIPT_UNAVAILABLE', documentKey: target.documentKey }
    }
    const jsValues = main[0]?.result ?? {}
    const scan = assembleScan(target, domScan, jsValues, jsPaths, started, headerScan, baseScan)
    return { ok: true, data: scan, tabId: target.tabId, tabUrl: target.url, documentKey: target.documentKey }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, code: 'INJECT_FAILED', message, documentKey: target.documentKey }
  }
}