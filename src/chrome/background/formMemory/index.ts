import {
  FORM_AUTOFILL_ROUTE,
  addFileNotices,
  applyCapture,
  isHostBlocked,
  markPageFilled,
  pageRefFor,
  planFill,
  type CapturedField,
  type FormActionResult,
  type FormMemoryState,
  type MemoryField,
  type PlannedValue,
} from '@/core/form-memory/model'
import { STORAGE_KEYS } from '@/core/constants'
import {
  loadFormFiles,
  pruneFormFiles,
  storeCapturedFilesWithReport,
} from '@/core/form-memory/files'
import { applyReviewCapture, pageReviewCount, resolvePageReview } from '@/core/form-memory/review'
import { loadFormMemory, updateFormMemory, watchFormMemory } from '@/core/form-memory/storage'
import { getActiveWebTab } from '@/chrome/contentScriptClient'
import { getChromeMessage, getExtensionName } from '@/core/i18n/chromeMessages'
import { createLogger } from '@/core/logging'
import { registerMessageHandler } from '@/core/messaging'
import { setPanelRouteIntent } from '@/core/panel/navigationSession'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { openExtensionPanel } from '@/platform/panel'

import type { FormPageResult } from '@/chrome/content/formMemory/types'

import { notify, runInTab } from './inject'

const logger = createLogger('form-memory')

export type FormActionSource = 'shortcut' | 'panel' | 'auto'

let cachedState: FormMemoryState | null = null
let stateLoad: Promise<FormMemoryState> | null = null

function getCachedState(): Promise<FormMemoryState> {
  if (cachedState) return Promise.resolve(cachedState)
  if (!stateLoad) {
    stateLoad = loadFormMemory()
      .then((state) => {
        cachedState = state
        return state
      })
      .finally(() => {
        stateLoad = null
      })
  }
  return stateLoad
}

const EMPTY: Omit<FormActionResult, 'ok'> = {
  filled: 0,
  cleared: 0,
  total: 0,
  populated: 0,
  matched: 0,
  saved: 0,
  shared: 0,
  review: 0,
  learn: true,
}

function scriptable(url: string | undefined): url is string {
  return Boolean(url && /^(https?|file):/i.test(url) && !isRestrictedCaptureUrl(url))
}

async function resolveTab(
  tab?: chrome.tabs.Tab,
  tabId?: number,
): Promise<chrome.tabs.Tab | undefined> {
  if (tabId != null) return chrome.tabs.get(tabId).catch(() => undefined)
  if (tab?.id != null && tab.url) return tab
  return (await getActiveWebTab()) ?? tab
}

function filledText(count: number): string {
  return count === 1
    ? getChromeMessage('formFilledOne')
    : getChromeMessage('formFilledOther').replace('{count}', String(count))
}

async function openPanelFallback(windowId: number | undefined): Promise<void> {
  const intent = setPanelRouteIntent(FORM_AUTOFILL_ROUTE)
  if (windowId != null) await openExtensionPanel({ windowId })
  await intent
}

export async function fillFormInTab(
  source: FormActionSource,
  tab?: chrome.tabs.Tab,
  tabId?: number,
): Promise<FormActionResult> {
  const target = await resolveTab(tab, tabId)
  if (target?.id == null) return { ok: false, reason: 'no-tab', ...EMPTY }
  if (!scriptable(target.url)) {
    if (source === 'shortcut') await openPanelFallback(target.windowId)
    return { ok: false, reason: 'restricted', ...EMPTY, url: target.url }
  }
  const state = await loadFormMemory()
  if (!state.settings.enabled) return { ok: false, reason: 'blocked', ...EMPTY, url: target.url }
  const ref = pageRefFor(target.url)
  const blocked = ref ? isHostBlocked(state.settings, ref.host) : false
  const plan = planFill(state, target.url, source !== 'auto')
  const base = {
    ...EMPTY,
    saved: plan.page.length,
    savedValues: plannedValues(plan.page),
    shared: plan.global.length + plan.shared.length,
    learn: state.settings.learn,
    url: target.url,
  }
  if (blocked) {
    return { ok: false, reason: 'blocked', ...base }
  }
  const late = {
    one: getChromeMessage('formFilledOne'),
    other: getChromeMessage('formFilledOther'),
  }
  const shared = [...plan.global, ...plan.shared]
  const page = await runInTab(target.id, {
    action: 'fill',
    fields: plan.page,
    shared,
    files: await loadFormFiles([...plan.page, ...shared]),
    overwrite: source !== 'auto',
    // Dependent lists load their options only after the list above them is filled.
    retry: true,
    watch: state.settings.learn,
    brand: getExtensionName(),
    late,
  })
  if (!page) {
    if (source === 'shortcut') await openPanelFallback(target.windowId)
    return { ok: false, reason: 'no-access', ...base }
  }
  if (page.filled > 0 && plan.pageId) {
    const pageId = plan.pageId
    void updateFormMemory((current) => markPageFilled(current, pageId, Date.now()))
  }
  if (source === 'shortcut' || (source === 'auto' && page.filled > 0)) {
    const notice =
      page.filled > 0
        ? filledText(page.filled)
        : plan.page.length + plan.global.length + plan.shared.length === 0
          ? getChromeMessage('formNothingSaved')
          : getChromeMessage('formAlreadyFilled')
    notify(target.id, notice)
  }
  if (page.filled > 0) await markApplied(target.id, ref?.id, page.filled)
  return { ok: true, ...base, ...pick(page), applied: await appliedCount(target.id, ref?.id) }
}

function pick(page: FormPageResult) {
  return {
    filled: page.filled,
    cleared: page.cleared,
    total: page.total,
    populated: page.populated,
    matched: page.matched,
  }
}

export async function clearFormInTab(
  source: FormActionSource,
  tab?: chrome.tabs.Tab,
  tabId?: number,
): Promise<FormActionResult> {
  const target = await resolveTab(tab, tabId)
  if (target?.id == null) return { ok: false, reason: 'no-tab', ...EMPTY }
  if (!scriptable(target.url)) {
    if (source === 'shortcut') await openPanelFallback(target.windowId)
    return { ok: false, reason: 'restricted', ...EMPTY, url: target.url }
  }
  const state = await loadFormMemory()
  if (!state.settings.enabled) return { ok: false, reason: 'blocked', ...EMPTY, url: target.url }
  const plan = planFill(state, target.url, true)
  const base = {
    ...EMPTY,
    saved: plan.page.length,
    savedValues: plannedValues(plan.page),
    learn: state.settings.learn,
    url: target.url,
  }
  const page = await runInTab(target.id, {
    action: 'clear',
    fields: plan.page,
    shared: [...plan.global, ...plan.shared],
    watch: state.settings.learn,
  })
  if (!page) {
    if (source === 'shortcut') await openPanelFallback(target.windowId)
    return { ok: false, reason: 'no-access', ...base }
  }
  if (source === 'shortcut') {
    notify(
      target.id,
      page.cleared > 0
        ? getChromeMessage('formCleared').replace('{count}', String(page.cleared))
        : getChromeMessage('formNothingToClear'),
    )
  }
  await clearApplied(target.id)
  return { ok: true, ...base, ...pick(page), applied: 0 }
}

async function inspectTab(tabId?: number): Promise<FormActionResult> {
  const target = await resolveTab(undefined, tabId)
  if (target?.id == null) return { ok: false, reason: 'no-tab', ...EMPTY }
  if (!scriptable(target.url)) return { ok: false, reason: 'restricted', ...EMPTY, url: target.url }
  const state = await loadFormMemory()
  if (!state.settings.enabled) return { ok: false, reason: 'blocked', ...EMPTY, url: target.url }
  const ref = pageRefFor(target.url)
  const plan = planFill(state, target.url, true)
  const base = {
    ...EMPTY,
    saved: plan.page.length,
    savedValues: plannedValues(plan.page),
    shared: plan.global.length + plan.shared.length,
    review: pageReviewCount(state, ref?.id),
    learn: state.settings.learn,
    url: target.url,
  }
  if (ref && isHostBlocked(state.settings, ref.host))
    return { ok: true, reason: 'blocked', ...base }
  const [page, frameAccess] = await Promise.all([
    runInTab(target.id, {
      action: 'inspect',
      fields: plan.page,
      shared: [...plan.global, ...plan.shared],
      watch: state.settings.learn,
    }),
    blockedFrameOrigins(target.id, target.url),
  ])
  if (!page) return { ok: false, reason: 'no-access', ...base }
  const matchedKeys = new Set(page.matchedKeys ?? [])
  const plannedFields = [...plan.page, ...plan.global, ...plan.shared].filter((field) =>
    matchedKeys.has(field.key),
  )
  return {
    ok: true,
    ...base,
    ...pick(page),
    planned: plannedValues(plannedFields),
    applied: await appliedCount(target.id, ref?.id),
    ...(frameAccess.length > 0 ? { frameAccess } : {}),
  }
}

const PLANNED_LIMIT = 60
const MASKED_VALUE = '••••••••'

function plannedValueText(field: MemoryField): string {
  if (field.inputType === 'password') return MASKED_VALUE
  if (typeof field.value === 'boolean') return field.value ? '✓' : ''
  if (Array.isArray(field.value)) return field.display || field.value.join(', ')
  return field.display || field.value
}

function plannedValues(fields: MemoryField[]): PlannedValue[] {
  const seen = new Set<string>()
  const planned: PlannedValue[] = []
  for (const field of fields) {
    if (field.kind === 'file' || seen.has(field.key)) continue
    seen.add(field.key)
    const value = plannedValueText(field)
    if (!value) continue
    planned.push({
      label: field.label || field.name || field.auto || field.key,
      value,
      secret: field.inputType === 'password',
    })
    if (planned.length >= PLANNED_LIMIT) break
  }
  return planned
}

type AppliedRecord = { pageId: string; filled: number }
type AppliedRecords = Record<string, AppliedRecord>

let appliedWrites: Promise<void> = Promise.resolve()

async function readAppliedRecords(): Promise<AppliedRecords> {
  const stored = await chrome.storage.session.get(STORAGE_KEYS.formMemoryApplied)
  return (stored[STORAGE_KEYS.formMemoryApplied] ?? {}) as AppliedRecords
}

function updateAppliedRecords(update: (records: AppliedRecords) => boolean): Promise<void> {
  const write = appliedWrites.then(async () => {
    const records = await readAppliedRecords()
    if (!update(records)) return
    await chrome.storage.session.set({ [STORAGE_KEYS.formMemoryApplied]: records })
  })
  appliedWrites = write.catch((error: unknown) => logger.warn('applied state write failed', error))
  return write
}

async function appliedCount(tabId: number, pageId: string | undefined): Promise<number> {
  if (!pageId) return 0
  const record = (await readAppliedRecords())[String(tabId)]
  return record?.pageId === pageId ? record.filled : 0
}

function markApplied(tabId: number, pageId: string | undefined, filled: number): Promise<void> {
  if (!pageId) return Promise.resolve()
  return updateAppliedRecords((records) => {
    records[String(tabId)] = { pageId, filled }
    return true
  })
}

function clearApplied(tabId: number): Promise<void> {
  return updateAppliedRecords((records) => {
    if (!(String(tabId) in records)) return false
    delete records[String(tabId)]
    return true
  })
}

/** Embedded frames from other sites need their own site access before their fields can be read. */
async function blockedFrameOrigins(tabId: number, topUrl: string): Promise<string[]> {
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null)
  const topOrigin = new URL(topUrl).origin
  const origins = new Set<string>()
  for (const frame of frames ?? []) {
    if (frame.frameId === 0 || !/^https?:/i.test(frame.url)) continue
    const origin = new URL(frame.url).origin
    if (origin !== topOrigin) origins.add(origin)
  }
  const blocked: string[] = []
  for (const origin of origins) {
    const allowed = await chrome.permissions
      .contains({ origins: [`${origin}/*`] })
      .catch(() => true)
    if (!allowed) blocked.push(origin)
  }
  return blocked
}

/** "Remember this page now": stores every value currently on the page, typed by the user or not. */
async function saveTab(tabId?: number): Promise<FormActionResult> {
  const target = await resolveTab(undefined, tabId)
  if (target?.id == null) return { ok: false, reason: 'no-tab', ...EMPTY }
  if (!scriptable(target.url)) return { ok: false, reason: 'restricted', ...EMPTY, url: target.url }
  const state = await loadFormMemory()
  if (!state.settings.enabled) return { ok: false, reason: 'blocked', ...EMPTY, url: target.url }
  const page = await runInTab(target.id, { action: 'snapshot', watch: true })
  if (!page) return { ok: false, reason: 'no-access', ...EMPTY, url: target.url }
  const url = target.url
  const ref = pageRefFor(url)
  const { fields, skipped } = await storeCapturedFilesWithReport(page.fields ?? [])
  const next = await updateFormMemory((current) => {
    const now = Date.now()
    const saved = applyCapture(current, { url, title: target.title, fields }, now)
    const resolved = ref ? resolvePageReview(saved, ref.id) : saved
    return addFileNotices(resolved, skipped, { url, title: target.title }, now)
  })
  const plan = planFill(next, url, false)
  return {
    ok: true,
    ...EMPTY,
    ...pick(page),
    saved: plan.page.length,
    savedValues: plannedValues(plan.page),
    learn: next.settings.learn,
    url,
  }
}

function capturedFields(raw: unknown[]): CapturedField[] {
  return raw
    .filter((item): item is CapturedField => Boolean(item && typeof item === 'object'))
    .slice(0, 200)
}

const pending = new Map<number, ReturnType<typeof setTimeout>>()

/** With site access, start learning watchers on load; filling always waits for the user shortcut or panel action. */
async function onPageReady(tabId: number): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  if (!tab?.url || !scriptable(tab.url) || tab.discarded) return
  const state = await getCachedState()
  if (!state.settings.enabled || !state.settings.learn) return
  const ref = pageRefFor(tab.url)
  if (!ref || isHostBlocked(state.settings, ref.host)) return
  if (!/^file:/i.test(tab.url)) {
    const allowed = await chrome.permissions
      .contains({ origins: [`${new URL(tab.url).origin}/*`] })
      .catch(() => false)
    if (!allowed) return
  }
  await runInTab(tabId, { action: 'inspect', watch: true })
}

function schedulePageReady(tabId: number): void {
  if (cachedState && (!cachedState.settings.enabled || !cachedState.settings.learn)) return
  const timer = pending.get(tabId)
  if (timer) clearTimeout(timer)
  pending.set(
    tabId,
    setTimeout(() => {
      pending.delete(tabId)
      void onPageReady(tabId).catch((error) => logger.debug('page ready failed', error))
    }, 350),
  )
}

const recent = new Map<string, number>()

/** Chrome's command and the in-page shortcut listener can both report one key press. */
export async function runFormCommand(
  command: 'form-fill' | 'form-clear',
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const now = Date.now()
  if (now - (recent.get(command) ?? 0) < 500) return
  recent.set(command, now)
  if (command === 'form-clear') await clearFormInTab('shortcut', tab)
  else await fillFormInTab('shortcut', tab)
}

export function registerFormMemory(): void {
  void getCachedState()
  registerMessageHandler('FORM_MEMORY_CAPTURE', async (message, sender) => {
    if (message.type !== 'FORM_MEMORY_CAPTURE') return
    const url = sender.tab?.url ?? message.url
    if (!scriptable(url) || !Array.isArray(message.fields)) return
    const captured = capturedFields(message.fields)
    const current = await loadFormMemory()
    if (captured.length === 0 || !current.settings.enabled || !current.settings.learn) return
    const title = sender.tab?.title ?? message.title
    const { fields, skipped } = await storeCapturedFilesWithReport(captured)
    await updateFormMemory((current) => {
      if (!current.settings.enabled || !current.settings.learn) return current
      const now = Date.now()
      const reviewed = applyReviewCapture(current, { url, title, fields }, now)
      return addFileNotices(reviewed, skipped, { url, title }, now)
    })
  })

  registerMessageHandler('FORM_MEMORY_RUN', async (message) => {
    if (message.type !== 'FORM_MEMORY_RUN') return
    switch (message.action) {
      case 'fill':
        return fillFormInTab('panel', undefined, message.tabId)
      case 'clear':
        return clearFormInTab('panel', undefined, message.tabId)
      case 'save':
        return saveTab(message.tabId)
      default:
        return inspectTab(message.tabId)
    }
  })

  chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.status === 'complete' && (!tab?.url || scriptable(tab.url))) schedulePageReady(tabId)
  })
  // Frames often load after the page itself, and each needs its own watcher.
  chrome.webNavigation.onCompleted.addListener((details) => {
    if (details.frameId !== 0 && scriptable(details.url)) schedulePageReady(details.tabId)
  })
  let pruneTimer: ReturnType<typeof setTimeout> | undefined
  watchFormMemory((state) => {
    cachedState = state
    clearTimeout(pruneTimer)
    pruneTimer = setTimeout(
      () => void pruneFormFiles(state).catch((error) => logger.debug('prune failed', error)),
      5000,
    )
  })
  chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'loading') void clearApplied(tabId)
  })
  chrome.tabs.onRemoved.addListener((tabId) => {
    const timer = pending.get(tabId)
    if (timer) clearTimeout(timer)
    pending.delete(tabId)
    void clearApplied(tabId)
  })
}
