import type { BookmarkCollection, BookmarkWorkspace } from './model'
import { assignCollection, createCollectionWithId, setCollectionFolderId } from './mutations'

export function bookmarksBarIdFromTree(nodes: chrome.bookmarks.BookmarkTreeNode[]): string {
  const root = nodes[0]?.children?.find((node) => node.id === '1') ?? nodes[0]?.children?.[0]
  return root?.id ?? '1'
}

export async function bookmarksBarId(): Promise<string> {
  return bookmarksBarIdFromTree(await chrome.bookmarks.getTree())
}

export function uniqueFolderTitle(existingTitles: readonly string[], base: string): string {
  const label = base.trim() || 'New folder'
  const names = new Set(existingTitles)
  if (!names.has(label)) return label
  let n = 2
  while (names.has(`${label} (${n})`)) n += 1
  return `${label} (${n})`
}

export async function folderExists(id: string): Promise<boolean> {
  try {
    const [node] = await chrome.bookmarks.get(id)
    return Boolean(node && !node.url)
  } catch {
    return false
  }
}

export async function findChildFolder(
  parentId: string,
  title: string,
): Promise<chrome.bookmarks.BookmarkTreeNode | undefined> {
  const children = await chrome.bookmarks.getChildren(parentId)
  return children.find((node) => !node.url && node.title === title)
}

export async function ensureCollectionFolder(
  collection: Pick<BookmarkCollection, 'name' | 'folderId'>,
  parentId?: string,
): Promise<string> {
  if (collection.folderId && (await folderExists(collection.folderId))) return collection.folderId
  const bar = parentId ?? (await bookmarksBarId())
  const existing = await findChildFolder(bar, collection.name)
  if (existing) return existing.id
  const created = await chrome.bookmarks.create({ parentId: bar, title: collection.name })
  return created.id
}

export async function createUniqueFolder(
  parentId: string,
  baseTitle: string,
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  const children = await chrome.bookmarks.getChildren(parentId)
  const title = uniqueFolderTitle(
    children.filter((node) => !node.url).map((node) => node.title),
    baseTitle,
  )
  return chrome.bookmarks.create({ parentId, title })
}

export async function placeBookmark(
  title: string,
  url: string,
  parentId: string,
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  const matches = await chrome.bookmarks.search({ url })
  const existing = matches[0]
  if (existing) {
    if (existing.parentId === parentId) return existing
    return chrome.bookmarks.move(existing.id, { parentId })
  }
  return chrome.bookmarks.create({ parentId, title, url })
}

export async function syncCollectionFolder(
  workspace: BookmarkWorkspace,
  collectionId: string,
): Promise<{ workspace: BookmarkWorkspace; folderId: string } | null> {
  const collection = workspace.collections[collectionId]
  if (!collection) return null
  const folderId = await ensureCollectionFolder(collection)
  return { workspace: setCollectionFolderId(workspace, collectionId, folderId), folderId }
}

export async function putBookmarkInCollection(
  workspace: BookmarkWorkspace,
  bookmarkId: string,
  collectionId: string,
): Promise<BookmarkWorkspace> {
  const synced = await syncCollectionFolder(workspace, collectionId)
  if (!synced) return workspace
  try {
    await chrome.bookmarks.move(bookmarkId, { parentId: synced.folderId })
  } catch {
    /* bookmark may already sit in the folder or have been removed */
  }
  return assignCollection(synced.workspace, bookmarkId, collectionId, true)
}

export async function saveBookmarkToCollection(
  workspace: BookmarkWorkspace,
  collectionId: string,
  title: string,
  url: string,
): Promise<BookmarkWorkspace | null> {
  const synced = await syncCollectionFolder(workspace, collectionId)
  if (!synced) return null
  const node = await placeBookmark(title, url, synced.folderId)
  return assignCollection(synced.workspace, node.id, collectionId, true)
}

export async function saveBookmarkToNewFolder(
  workspace: BookmarkWorkspace,
  title: string,
  url: string,
  folderTitle: string,
): Promise<BookmarkWorkspace> {
  const bar = await bookmarksBarId()
  const folder = await createUniqueFolder(bar, folderTitle)
  const node = await placeBookmark(title, url, folder.id)
  const created = createCollectionWithId(workspace, folder.title, 'folder', 'slate', folder.id)
  return assignCollection(created.workspace, node.id, created.id, true)
}

export const BOOKMARK_MENU_FOLDER_LIMIT = 200
const MENU_TITLE_MAX = 72

export interface BookmarkMenuFolder {
  id: string
  title: string
}

function clipMenuTitle(title: string): string {
  if (title.length <= MENU_TITLE_MAX) return title
  return `…${title.slice(-(MENU_TITLE_MAX - 1))}`
}

/** Chrome bookmark folders in tree order, for the Add to collection submenu. */
export async function listBookmarkFoldersForMenu(
  limit = BOOKMARK_MENU_FOLDER_LIMIT,
): Promise<BookmarkMenuFolder[]> {
  if (!chrome.bookmarks?.getTree) return []
  const tree = await chrome.bookmarks.getTree()
  const folders: BookmarkMenuFolder[] = []
  const walk = (node: chrome.bookmarks.BookmarkTreeNode, path: string[]) => {
    if (folders.length >= limit) return
    if (node.url) return
    const isRoot = node.id === '0' || !node.title
    const nextPath = isRoot ? path : [...path, node.title]
    if (!isRoot) {
      folders.push({ id: node.id, title: clipMenuTitle(nextPath.join(' › ')) })
    }
    node.children?.forEach((child) => walk(child, nextPath))
  }
  tree.forEach((node) => walk(node, []))
  return folders
}

export async function saveBookmarkToChromeFolder(
  workspace: BookmarkWorkspace,
  folderId: string,
  title: string,
  url: string,
): Promise<BookmarkWorkspace> {
  if (!(await folderExists(folderId))) return workspace
  const node = await placeBookmark(title, url, folderId)
  const match = Object.values(workspace.collections).find((collection) => collection.folderId === folderId)
  return match ? assignCollection(workspace, node.id, match.id, true) : workspace
}
