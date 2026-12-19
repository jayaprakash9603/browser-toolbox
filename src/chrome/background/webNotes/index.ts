import { broadcastToTabFrames, ensureContentScriptInTab, getActiveWebTab } from '@/chrome/contentScriptClient'
import {
  addReply,
  buildExportPayload,
  clearAllWebNotes,
  clearPageComments,
  createComment,
  editComment,
  isExcludedHost,
  isFeatureActive,
  isQuotaError,
  loadAllPageRecords,
  loadPageRecord,
  loadWebNoteSettings,
  moveComments,
  parseExportPayload,
  resolvePageContext,
  savePageRecord,
  setCommentChecklist,
  setCommentColor,
  setCommentPinned,
  setCommentStatus,
  setCommentTags,
  softDeleteComment,
  undoDeleteComment,
  updateWebNoteSettings,
  upsertPageComments,
  watchWebNotes,
  type WebNoteComment,
  type WebNoteIntent,
  type WebNotePageRecord,
  type WebNoteSettings,
} from '@/core/webNotes'
import { createLogger } from '@/core/logging'
import { registerMessageHandler } from '@/core/messaging'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { WEB_NOTES_HOST_ID } from '@/core/webNotes/constants'
import { authorFromSettings } from '@/core/webNotes/settings'
import { setPanelRouteIntent } from '@/core/panel/navigationSession'
import { WEB_NOTES_ROUTE } from '@/core/webNotes/types'
import { openExtensionPanel } from '@/platform/panel'

import { enqueueContextMenuRebuild } from '../contextMenus'
import { WEB_NOTES_JS } from './injectPaths'
import { intentFromMenuItem, refreshWebNotesToggleMenu, webNotesMenuKey } from './menus'

const logger = createLogger('web-notes')
let settingsCache: WebNoteSettings | null = null

function scriptable(url: string | undefined): url is string {
  return Boolean(url && /^(https?|file):/i.test(url) && !isRestrictedCaptureUrl(url))
}

async function getCachedSettings(): Promise<WebNoteSettings> {
  if (settingsCache) return settingsCache
  settingsCache = await loadWebNoteSettings()
  return settingsCache
}

function hostExcluded(url: string, settings: WebNoteSettings): boolean {
  try {
    const host = new URL(url).hostname
    return Boolean(host && isExcludedHost(host, settings.excludedDomains))
  } catch {
    return true
  }
}

async function bootWebNotesFrames(tabId: number): Promise<void> {
  const frames = (await chrome.webNavigation.getAllFrames({ tabId }).catch(() => [])) ?? []
  await Promise.all(
    frames
      .filter((frame) => frame.frameId !== 0)
      .map((frame) =>
        chrome.tabs
          .sendMessage(tabId, { type: 'WEB_NOTES_BOOT', intent: 'boot' }, { frameId: frame.frameId })
          .catch(() => undefined),
      ),
  )
}

function overlayUrl(): string {
  return chrome.runtime.getURL('web-notes.html')
}

async function resolveTab(tab?: chrome.tabs.Tab, tabId?: number): Promise<chrome.tabs.Tab | undefined> {
  if (tabId != null) return chrome.tabs.get(tabId).catch(() => undefined)
  if (tab?.id != null) return tab
  return getActiveWebTab()
}

async function pingWebNotesTab(tabId: number): Promise<boolean> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, { type: 'WEB_NOTES_PING' }, { frameId: 0 })) as
      | { ok?: boolean }
      | undefined
    return Boolean(response?.ok)
  } catch {
    return false
  }
}

async function overlayPresent(tabId: number): Promise<boolean> {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (hostId: string) => Boolean(document.getElementById(hostId)),
      args: [WEB_NOTES_HOST_ID],
    })
    return Boolean(result?.result)
  } catch {
    return false
  }
}

async function injectOverlay(
  tabId: number,
  payload: { enabled: boolean; src?: string; intent?: WebNoteIntent },
): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (data: Record<string, unknown>) => {
      ;(window as Window & { __TBX_WEB_NOTES__?: Record<string, unknown> }).__TBX_WEB_NOTES__ = data
    },
    args: [payload],
  })
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [WEB_NOTES_JS],
  })
}

export async function runWebNotesIntent(
  intent: WebNoteIntent,
  tab?: chrome.tabs.Tab,
  click?: { x: number; y: number },
  selectionText?: string,
  pageUrl?: string,
  frameId = 0,
): Promise<{ ok: boolean; reason?: string }> {
  const target = await resolveTab(tab)
  if (target?.id == null) return { ok: false, reason: 'no-tab' }
  const targetUrl = target.url || pageUrl
  if (!scriptable(targetUrl)) {
    if (target.windowId != null) {
      await setPanelRouteIntent(WEB_NOTES_ROUTE)
      await openExtensionPanel({ windowId: target.windowId, tabId: target.id })
    }
    return { ok: false, reason: 'restricted' }
  }
  const settings = await getCachedSettings()
  if (!isFeatureActive(settings, Boolean(target.incognito))) {
    if (target.windowId != null) {
      await setPanelRouteIntent(WEB_NOTES_ROUTE)
      await openExtensionPanel({ windowId: target.windowId, tabId: target.id })
    }
    return { ok: false, reason: 'disabled' }
  }
  if (hostExcluded(targetUrl, settings)) return { ok: false, reason: 'excluded' }

  const hasRuntime = await pingWebNotesTab(target.id)
  if (!hasRuntime) {
    try {
      await ensureContentScriptInTab(target.id)
    } catch (error) {
      logger.warn('web notes content script inject failed', error)
      return { ok: false, reason: 'inject-failed' }
    }
  }

  const targetFrameId = intent === 'add-comment' || intent === 'add-note' ? frameId : 0
  try {
    await chrome.tabs.sendMessage(
      target.id,
      {
        type: 'WEB_NOTES_COMMAND',
        intent,
        click,
        selectionText,
      },
      { frameId: targetFrameId },
    )
  } catch (error) {
    logger.debug('command delivery failed', error)
    if (targetFrameId !== 0) {
      await chrome.tabs
        .sendMessage(
          target.id,
          { type: 'WEB_NOTES_COMMAND', intent, click, selectionText },
          { frameId: 0 },
        )
        .catch(() => undefined)
    }
  }
  return { ok: true }
}

export async function handleWebNotesMenuClick(
  menuItemId: string,
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const intent = intentFromMenuItem(menuItemId)
  const point = info as chrome.contextMenus.OnClickData & { x?: number; y?: number }
  const click = typeof point.x === 'number' && typeof point.y === 'number' ? { x: point.x, y: point.y } : undefined
  await runWebNotesIntent(intent, tab, click, info.selectionText, info.pageUrl, info.frameId ?? 0)
}

async function combinedRecord(url: string, title: string): Promise<WebNotePageRecord | null> {
  const context = await resolvePageContext(url, title)
  if (!context) return null
  const pageRecord = (await loadPageRecord(context.page.id)) ?? { page: context.page, comments: [] }
  const domainRecord = await loadPageRecord(context.domainPage.id)
  const comments = [
    ...pageRecord.comments,
    ...(domainRecord?.comments.filter((item) => item.type === 'general') ?? []),
  ]
  return { page: pageRecord.page, comments }
}

function mutateComment(
  comment: WebNoteComment,
  message: Extract<import('@/core/messaging').ExtensionMessage, { type: 'WEB_NOTES_MUTATE_COMMENT' }>,
): WebNoteComment {
  switch (message.action) {
    case 'edit':
      return editComment(comment, message.content ?? comment.content)
    case 'resolve':
      return setCommentStatus(comment, 'resolved')
    case 'reopen':
      return setCommentStatus(comment, 'open')
    case 'pin':
      return setCommentPinned(comment, true)
    case 'unpin':
      return setCommentPinned(comment, false)
    case 'delete':
      return softDeleteComment(comment)
    case 'undo-delete':
      return undoDeleteComment(comment)
    case 'reply':
      return addReply(comment, message.content ?? '', comment.author)
    case 'tags':
      return setCommentTags(comment, message.tags ?? comment.tags)
    case 'color':
      return setCommentColor(comment, message.color)
    case 'checklist':
      return setCommentChecklist(comment, message.checklist ?? comment.checklist ?? [])
    case 'reattach':
    case 'move-anchor':
      return {
        ...comment,
        anchor: message.anchor ?? comment.anchor,
        needsReattach: false,
        updatedAt: Date.now(),
        version: comment.version + 1,
      }
    default:
      return comment
  }
}

export function registerWebNotes(): void {
  registerMessageHandler('WEB_NOTES_GET_STATE', async (message, sender) => {
    const url = message.type === 'WEB_NOTES_GET_STATE' ? (message.url ?? sender.tab?.url ?? '') : sender.tab?.url ?? ''
    const title =
      message.type === 'WEB_NOTES_GET_STATE' ? (message.title ?? sender.tab?.title ?? '') : sender.tab?.title ?? ''
    const settings = await getCachedSettings()
    const record = url ? await combinedRecord(url, title) : null
    return {
      settings,
      page: record?.page ?? null,
      comments: record?.comments ?? [],
      unsupported: !scriptable(url),
      incognito: Boolean(sender.tab?.incognito),
    }
  })

  registerMessageHandler('WEB_NOTES_SAVE_COMMENT', async (message) => {
    if (message.type !== 'WEB_NOTES_SAVE_COMMENT') return
    try {
      return await upsertPageComments(message.page, (comments) => [...comments, message.comment])
    } catch (error) {
      return { error: isQuotaError(error) ? 'quota' : 'save-failed' }
    }
  })

  registerMessageHandler('WEB_NOTES_MUTATE_COMMENT', async (message) => {
    if (message.type !== 'WEB_NOTES_MUTATE_COMMENT') return
    const record = await loadPageRecord(message.pageId)
    if (!record) return { error: 'missing' }
    const comments = record.comments.map((item) =>
      item.id === message.commentId ? mutateComment(item, message) : item,
    )
    return savePageRecord({ ...record, comments })
  })

  registerMessageHandler('WEB_NOTES_PATCH_SETTINGS', async (message) => {
    if (message.type !== 'WEB_NOTES_PATCH_SETTINGS') return
    const next = await updateWebNoteSettings((current) => ({ ...current, ...message.patch }))
    settingsCache = next
    await refreshWebNotesToggleMenu(next.inPageCommentsVisible)
    return next
  })

  registerMessageHandler('WEB_NOTES_COMMAND', async (message, sender) => {
    if (message.type !== 'WEB_NOTES_COMMAND') return
    const topOnly = message.intent !== 'add-comment' && message.intent !== 'add-note'
    return runWebNotesIntent(
      message.intent,
      sender.tab,
      message.click,
      message.selectionText,
      sender.tab?.url,
      topOnly ? 0 : (sender.frameId ?? 0),
    )
  })

  registerMessageHandler('WEB_NOTES_FRAME_SELECTION', async (message, sender) => {
    if (message.type !== 'WEB_NOTES_FRAME_SELECTION') return
    const tabId = sender.tab?.id
    if (tabId == null) return { ok: false }
    if (!(await pingWebNotesTab(tabId))) {
      await ensureContentScriptInTab(tabId).catch(() => undefined)
      await chrome.tabs
        .sendMessage(tabId, { type: 'WEB_NOTES_BOOT', intent: 'boot' }, { frameId: 0 })
        .catch(() => undefined)
    }
    await chrome.tabs
      .sendMessage(
        tabId,
        {
          type: 'WEB_NOTES_FRAME_SELECTION',
          intent: message.intent,
          text: message.text,
          rect: message.rect,
          anchor: message.anchor,
          frameUrl: message.frameUrl ?? sender.url,
          frameId: sender.frameId ?? 0,
        } satisfies import('@/core/messaging').ExtensionMessage,
        { frameId: 0 },
      )
      .catch(() => undefined)
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_FRAME_HOVER', async (message, sender) => {
    if (message.type !== 'WEB_NOTES_FRAME_HOVER') return
    const tabId = sender.tab?.id
    if (tabId == null) return { ok: false }
    await chrome.tabs
      .sendMessage(
        tabId,
        {
          type: 'WEB_NOTES_FRAME_HOVER',
          id: message.id,
          rect: message.rect,
          frameUrl: message.frameUrl ?? sender.url,
        },
        { frameId: 0 },
      )
      .catch(() => undefined)
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_FRAME_SYNC', async (message, sender) => {
    const tabId = sender.tab?.id
    if (tabId == null) return { ok: false }
    const url = sender.tab?.url ?? ''
    const title = sender.tab?.title ?? ''
    const incoming = message.type === 'WEB_NOTES_FRAME_SYNC' ? message : undefined
    const settings = incoming?.settings ?? (await getCachedSettings())
    const comments = incoming?.comments ?? (url ? ((await combinedRecord(url, title))?.comments ?? []) : [])
    await broadcastToTabFrames(tabId, {
      type: 'WEB_NOTES_FRAME_SYNC',
      settings,
      comments,
      activeId: incoming?.activeId ?? null,
    })
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_ENSURE_OVERLAY', async (message, sender) => {
    const intent = message.type === 'WEB_NOTES_ENSURE_OVERLAY' ? (message.intent ?? 'boot') : 'boot'
    const tabId = message.type === 'WEB_NOTES_ENSURE_OVERLAY' ? message.tabId : undefined
    const tab = await resolveTab(sender.tab, tabId)
    if (tab?.id == null) return { ok: false, reason: 'no-tab' }
    if (tabId != null && sender.tab?.id !== tabId) {
      return runWebNotesIntent(intent, tab)
    }
    if (!(await overlayPresent(tab.id))) {
      await injectOverlay(tab.id, { enabled: true, src: overlayUrl(), intent }).catch(() => undefined)
    }
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_CLEAR_PAGE', async (message) => {
    if (message.type !== 'WEB_NOTES_CLEAR_PAGE') return
    await clearPageComments(message.pageId)
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_CLEAR_ALL', async () => {
    await clearAllWebNotes()
    return { ok: true }
  })

  registerMessageHandler('WEB_NOTES_EXPORT', async () => {
    const [pages, settings] = await Promise.all([loadAllPageRecords(), loadWebNoteSettings()])
    return buildExportPayload(pages, settings)
  })

  registerMessageHandler('WEB_NOTES_IMPORT', async (message) => {
    if (message.type !== 'WEB_NOTES_IMPORT') return
    const parsed = parseExportPayload(message.json)
    if (!parsed) return { ok: false, error: 'invalid' }
    for (const record of parsed.pages) {
      const existing = (await loadPageRecord(record.page.id))?.comments ?? []
      const seen = new Set(existing.map((item) => item.id))
      await savePageRecord({
        page: record.page,
        comments: [...existing, ...record.comments.filter((item) => !seen.has(item.id))],
      })
    }
    return { ok: true, pages: parsed.pages.length }
  })

  registerMessageHandler('WEB_NOTES_MOVE_PAGE', async (message) => {
    if (message.type !== 'WEB_NOTES_MOVE_PAGE') return
    const from = await loadPageRecord(message.fromPageId)
    const to = await loadPageRecord(message.toPageId)
    if (!from || !to) return { ok: false }
    await savePageRecord({ ...to, comments: [...to.comments, ...moveComments(from.comments, to.page.id)] })
    return { ok: true }
  })

  let menuKey: string | null = null
  void getCachedSettings().then((settings) => {
    menuKey ??= webNotesMenuKey(settings)
  })
  watchWebNotes((change) => {
    if (change.settings) {
      settingsCache = change.settings
      const key = webNotesMenuKey(change.settings)
      if (menuKey != null && key !== menuKey) void enqueueContextMenuRebuild()
      menuKey = key
      void refreshWebNotesToggleMenu(change.settings.inPageCommentsVisible)
      if (isFeatureActive(change.settings, false)) {
        void chrome.tabs
          .query({ url: ['http://*/*', 'https://*/*', 'file://*/*'] })
          .then((tabs) => {
            for (const tab of tabs) if (tab.id != null && !tab.discarded) bootTab(tab.id)
          })
          .catch(() => undefined)
      }
    }
  })

  const pending = new Map<number, ReturnType<typeof setTimeout>>()
  const bootTab = (tabId: number) => {
    const timer = pending.get(tabId)
    if (timer) clearTimeout(timer)
    pending.set(
      tabId,
      setTimeout(() => {
        pending.delete(tabId)
        void (async () => {
          const tab = await chrome.tabs.get(tabId).catch(() => undefined)
          if (!tab?.url || !scriptable(tab.url)) return
          const settings = await getCachedSettings()
          if (!isFeatureActive(settings, Boolean(tab.incognito))) return
          if (!settings.autoRestore && !settings.selectionToolbarEnabled && !settings.floatingSidebarEnabled) return
          if (hostExcluded(tab.url, settings)) return
          const hasRuntime = await pingWebNotesTab(tabId)
          if (!hasRuntime) {
            await ensureContentScriptInTab(tabId).catch(() => undefined)
          }
          await chrome.tabs
            .sendMessage(tabId, { type: 'WEB_NOTES_BOOT', intent: 'boot' }, { frameId: 0 })
            .catch(() => undefined)
          await bootWebNotesFrames(tabId)
        })()
      }, 250),
    )
  }

  chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'complete') bootTab(tabId)
  })
  chrome.webNavigation.onCompleted.addListener((details) => {
    if (!scriptable(details.url)) return
    if (details.frameId === 0) {
      bootTab(details.tabId)
      return
    }
    void (async () => {
      const tab = await chrome.tabs.get(details.tabId).catch(() => undefined)
      const settings = await getCachedSettings()
      if (!tab || !isFeatureActive(settings, Boolean(tab.incognito)) || hostExcluded(details.url, settings)) return
      await chrome.tabs
        .sendMessage(details.tabId, { type: 'WEB_NOTES_BOOT', intent: 'boot' }, { frameId: details.frameId })
        .catch(() => undefined)
    })()
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    const timer = pending.get(tabId)
    if (timer) clearTimeout(timer)
    pending.delete(tabId)
  })

  if (chrome.tabs?.query) {
    void chrome.tabs
      .query({ url: ['http://*/*', 'https://*/*', 'file://*/*'] })
      .then((tabs) => {
        for (const tab of tabs) {
          if (tab.id != null && !tab.discarded) bootTab(tab.id)
        }
      })
      .catch(() => undefined)
  }
}

export { createComment, authorFromSettings }
