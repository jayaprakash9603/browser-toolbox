import {
  BOOKMARK_HEALTH_ALARM,
  BOOKMARK_REMINDER_PREFIX,
  BOOKMARKS_ROUTE,
  BOOKMARKS_TOOL_ID,
  itemMeta,
  listBookmarkFoldersForMenu,
  loadBookmarkWorkspace,
  saveBookmarkToChromeFolder,
  saveBookmarkToCollection,
  saveBookmarkToNewFolder,
  saveBookmarkWorkspace,
  upsertItem,
} from '@/core/bookmarks'
import { runScheduledHealthScan } from './healthScan'
import { promptBookmarkFolderName, showBookmarkSavedToast } from './pageUi'
import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { setPanelRouteIntent } from '@/core/panel/navigationSession'
import { stashPayload } from '@/core/payloads'
import { requestPermissions } from '@/core/permissions/siteAccess'
import { openExtensionPanel } from '@/platform/panel'

export const BM_PARENT = 'toolbox.bookmarks'
export const BM_PAGE = 'toolbox.bookmarks.page'
export const BM_LINK = 'toolbox.bookmarks.link'
export const BM_FAVORITE = 'toolbox.bookmarks.favorite'
export const BM_COLLECTION = 'toolbox.bookmarks.collection'
export const BM_COLLECTION_NEW = 'toolbox.bookmarks.folder.new'
export const BM_COLLECTION_SEP = 'toolbox.bookmarks.folder.sep'
export const BM_READING = 'toolbox.bookmarks.reading'
export const BM_NOTE = 'toolbox.bookmarks.note'
export const BM_OPEN = 'toolbox.bookmarks.open'
const COLLECTION_PREFIX = 'toolbox.bookmarks.collection.'
const INTO_PREFIX = 'toolbox.bookmarks.into.'

export function isBookmarkMenuItem(id: string): boolean {
  return id === BM_PARENT || id.startsWith('toolbox.bookmarks.')
}

export function buildBookmarkMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  create({
    id: BM_PARENT,
    title: getChromeMessage('contextMenuBookmarksParent'),
    contexts: ['page', 'frame', 'link', 'selection'],
  })
  create({ id: BM_LINK, parentId: BM_PARENT, title: getChromeMessage('contextMenuBookmarksLink'), contexts: ['link'] })
  create({ id: BM_FAVORITE, parentId: BM_PARENT, title: getChromeMessage('contextMenuBookmarksFavorite'), contexts: ['page', 'frame', 'link'] })
  create({ id: BM_COLLECTION, parentId: BM_PARENT, title: getChromeMessage('contextMenuBookmarksCollection'), contexts: ['page', 'frame', 'link'] })
  create({
    id: BM_COLLECTION_NEW,
    parentId: BM_COLLECTION,
    title: getChromeMessage('contextMenuBookmarksNewFolder'),
    contexts: ['page', 'frame', 'link'],
  })
  create({
    id: BM_COLLECTION_SEP,
    parentId: BM_COLLECTION,
    type: 'separator',
    contexts: ['page', 'frame', 'link'],
  })
  create({ id: BM_NOTE, parentId: BM_PARENT, title: getChromeMessage('contextMenuBookmarksNote'), contexts: ['selection'] })
  create({ id: BM_OPEN, parentId: BM_PARENT, title: getChromeMessage('contextMenuBookmarksOpen'), contexts: ['page', 'frame', 'link', 'selection'] })
  void addCollectionChildren(create)
}

function folderMenuItem(id: string, title: string): chrome.contextMenus.CreateProperties {
  return {
    id,
    parentId: BM_COLLECTION,
    title,
    contexts: ['page', 'frame', 'link'],
  }
}

async function addCollectionChildren(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): Promise<void> {
  try {
    const chromeFolders = await listBookmarkFoldersForMenu()
    if (chromeFolders.length) {
      chromeFolders.forEach((folder) => {
        create(folderMenuItem(INTO_PREFIX + folder.id, folder.title))
      })
      return
    }
    const workspace = await loadBookmarkWorkspace()
    Object.values(workspace.collections)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((collection) => {
        create(folderMenuItem(COLLECTION_PREFIX + collection.id, collection.name))
      })
  } catch {
    return
  }
}

function addFolderMenuItem(folderId: string, title: string): void {
  chrome.contextMenus.create(folderMenuItem(INTO_PREFIX + folderId, title), () => {
    void chrome.runtime.lastError
  })
}

export async function handleBookmarkMenuClick(
  menuItemId: string,
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  if (menuItemId === BM_OPEN) {
    await openOrganizer(tab)
    return
  }
  if (menuItemId === BM_NOTE) {
    const ready = stashPayload({
      toolId: BOOKMARKS_TOOL_ID,
      text: info.selectionText?.trim(),
      pageUrl: info.pageUrl ?? tab?.url,
      pageTitle: tab?.title,
    })
    await Promise.all([ready, openOrganizer(tab)])
    return
  }
  const url = menuItemId === BM_LINK ? info.linkUrl : info.pageUrl ?? tab?.url
  const title = tab?.title || url || 'Bookmark'
  if (!url || !/^https?:/i.test(url)) return
  if (!(await requestPermissions({ permissions: ['bookmarks'] }))) return
  const tabId = tab?.id
  if (menuItemId === BM_COLLECTION_NEW) {
    const defaultName = getChromeMessage('contextMenuBookmarksNewFolder')
    const prompted = await promptBookmarkFolderName(tabId, defaultName, folderPromptText())
    if (prompted === null) return
    const folderName = prompted ?? defaultName
    const workspace = await loadBookmarkWorkspace()
    const known = new Set(Object.keys(workspace.collections))
    const next = await saveBookmarkToNewFolder(workspace, title, url, folderName)
    await saveBookmarkWorkspace(next)
    const createdId = Object.keys(next.collections).find((id) => !known.has(id))
    const created = createdId ? next.collections[createdId] : undefined
    if (created?.folderId) addFolderMenuItem(created.folderId, created.name)
    await announceSaved(tabId, created?.name ?? folderName)
    return
  }
  if (menuItemId.startsWith(INTO_PREFIX)) {
    const folderId = menuItemId.slice(INTO_PREFIX.length)
    const workspace = await loadBookmarkWorkspace()
    const next = await saveBookmarkToChromeFolder(workspace, folderId, title, url)
    await saveBookmarkWorkspace(next)
    await announceSaved(tabId, await chromeFolderTitle(folderId))
    return
  }
  if (menuItemId.startsWith(COLLECTION_PREFIX)) {
    const collectionId = menuItemId.slice(COLLECTION_PREFIX.length)
    const workspace = await loadBookmarkWorkspace()
    const next = await saveBookmarkToCollection(workspace, collectionId, title, url)
    if (!next) return
    await saveBookmarkWorkspace(next)
    await announceSaved(tabId, workspace.collections[collectionId]?.name ?? title)
    return
  }
  if (menuItemId !== BM_FAVORITE && menuItemId !== BM_LINK && menuItemId !== BM_PAGE && menuItemId !== BM_READING) {
    return
  }
  const created = await saveOrFind(title, url)
  if (!created) return
  if (menuItemId === BM_FAVORITE) await patchItem(created.id, { favorite: true })
  if (menuItemId === BM_READING) await patchItem(created.id, { readingStatus: 'unread' })
  await announceSaved(tabId, savedDetail(menuItemId, title))
}

function folderPromptText() {
  return {
    title: getChromeMessage('bookmarkFolderPromptTitle'),
    create: getChromeMessage('bookmarkFolderPromptCreate'),
    cancel: getChromeMessage('bookmarkFolderPromptCancel'),
  }
}

function savedDetail(menuItemId: string, title: string): string {
  if (menuItemId === BM_FAVORITE) return getChromeMessage('bookmarkToastFavorite')
  if (menuItemId === BM_READING) return getChromeMessage('bookmarkToastReading')
  return title
}

async function chromeFolderTitle(folderId: string): Promise<string> {
  try {
    const [node] = await chrome.bookmarks.get(folderId)
    return node?.title || getChromeMessage('bookmarkToastBar')
  } catch {
    return getChromeMessage('bookmarkToastBar')
  }
}

async function announceSaved(tabId: number | undefined, detail: string): Promise<void> {
  await showBookmarkSavedToast(tabId, detail, {
    heading: getChromeMessage('bookmarkToastHeading'),
    dismiss: getChromeMessage('bookmarkToastDismiss'),
  })
}

async function saveOrFind(title: string, url: string): Promise<chrome.bookmarks.BookmarkTreeNode | null> {
  const matches = await chrome.bookmarks.search({ url })
  if (matches[0]) return matches[0]
  const tree = await chrome.bookmarks.getTree()
  const parent = defaultFolderId(tree)
  return chrome.bookmarks.create({ parentId: parent, title, url })
}

function defaultFolderId(nodes: chrome.bookmarks.BookmarkTreeNode[]): string {
  const root = nodes[0]?.children?.find((node) => node.id === '1') ?? nodes[0]?.children?.[0]
  return root?.id ?? '1'
}

async function patchItem(id: string, patch: Parameters<typeof upsertItem>[2]): Promise<void> {
  const workspace = await loadBookmarkWorkspace()
  await saveBookmarkWorkspace(upsertItem(workspace, id, { ...itemMeta(workspace, id), ...patch }))
}

/** Open in the same turn as the click: awaiting storage first drops the user gesture. */
function openOrganizer(tab?: chrome.tabs.Tab): Promise<void> {
  const intent = setPanelRouteIntent(BOOKMARKS_ROUTE).then(() => {
    void chrome.runtime.sendMessage({ type: 'PANEL_ROUTE_APPLY', route: BOOKMARKS_ROUTE }).catch(() => undefined)
  })
  const opened = openExtensionPanel({ windowId: tab?.windowId, tabId: tab?.id })
  return Promise.all([intent, opened]).then(() => undefined)
}

export function bindBookmarkFolderMenuSync(rebuild: () => void): void {
  const api = chrome.bookmarks
  if (!api?.onCreated?.addListener) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(rebuild, 250)
  }
  api.onCreated.addListener((_id, node) => {
    if (!node.url) schedule()
  })
  api.onRemoved?.addListener(() => schedule())
  api.onChanged?.addListener(() => schedule())
  api.onMoved?.addListener(() => schedule())
}

export function registerBookmarkAlarms(): void {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === BOOKMARK_HEALTH_ALARM) {
      void runScheduledHealthScan()
      return
    }
    if (!alarm.name.startsWith(BOOKMARK_REMINDER_PREFIX)) return
    void chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('public/icons/icon128.png'),
      title: getChromeMessage('bookmarkReminderTitle'),
      message: getChromeMessage('contextMenuBookmarksReading'),
    })
  })
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes['toolbox.bookmarks.workspace.v1']) return
    void syncReminderAlarms()
  })
  void syncReminderAlarms()
}

async function syncReminderAlarms(): Promise<void> {
  const workspace = await loadBookmarkWorkspace()
  const alarms = await chrome.alarms.getAll()
  for (const alarm of alarms) {
    if (alarm.name.startsWith(BOOKMARK_REMINDER_PREFIX)) await chrome.alarms.clear(alarm.name)
  }
  for (const [id, item] of Object.entries(workspace.items)) {
    if (!item.reminderAt || item.reminderAt <= Date.now()) continue
    await chrome.alarms.create(BOOKMARK_REMINDER_PREFIX + id, { when: item.reminderAt })
  }
  if (workspace.prefs.healthSchedule === 'daily') {
    await chrome.alarms.create(BOOKMARK_HEALTH_ALARM, { periodInMinutes: 24 * 60 })
  } else {
    await chrome.alarms.clear(BOOKMARK_HEALTH_ALARM)
  }
}
