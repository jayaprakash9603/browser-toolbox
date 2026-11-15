import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BM_COLLECTION,
  BM_COLLECTION_NEW,
  BM_COLLECTION_SEP,
  BM_OPEN,
  BM_PARENT,
  buildBookmarkMenus,
  handleBookmarkMenuClick,
} from '@/chrome/background/bookmarks'
import {
  ensureCollectionFolder,
  parseBookmarkWorkspace,
  saveBookmarkToCollection,
  saveBookmarkToNewFolder,
} from '@/core/bookmarks'
import { STORAGE_KEYS } from '@/core/constants'
import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { resetChromeMockStorage } from './setup'

type Node = {
  id: string
  title: string
  url?: string
  parentId?: string
  children?: string[]
}

function installBookmarkMock() {
  const nodes = new Map<string, Node>()
  let seq = 10
  nodes.set('0', { id: '0', title: '', children: ['1'] })
  nodes.set('1', { id: '1', title: 'Bookmarks bar', parentId: '0', children: [] })

  const asNode = (node: Node): chrome.bookmarks.BookmarkTreeNode => ({
    id: node.id,
    title: node.title,
    url: node.url,
    parentId: node.parentId,
    syncing: false,
  })

  const bookmarks = {
    getTree: vi.fn(async () => {
      const walk = (id: string): chrome.bookmarks.BookmarkTreeNode => {
        const node = nodes.get(id)!
        return { ...asNode(node), children: node.children?.map(walk) }
      }
      return [walk('0')]
    }),
    get: vi.fn(async (id: string | string[]) => {
      const ids = Array.isArray(id) ? id : [id]
      return ids.map((one) => {
        const node = nodes.get(one)
        if (!node) throw new Error('not found')
        return asNode(node)
      })
    }),
    getChildren: vi.fn(async (id: string) => {
      const node = nodes.get(id)
      if (!node) throw new Error('not found')
      return (node.children ?? []).map((childId) => asNode(nodes.get(childId)!))
    }),
    search: vi.fn(async (query: string | { url?: string }) => {
      const url = typeof query === 'string' ? undefined : query.url
      return [...nodes.values()].filter((node) => node.url && (!url || node.url === url)).map(asNode)
    }),
    create: vi.fn(async (info: { parentId?: string; title?: string; url?: string }) => {
      const id = String(seq++)
      const parentId = info.parentId ?? '1'
      const node: Node = {
        id,
        title: info.title ?? '',
        url: info.url,
        parentId,
        children: info.url ? undefined : [],
      }
      nodes.set(id, node)
      nodes.get(parentId)?.children?.push(id)
      return asNode(node)
    }),
    move: vi.fn(async (id: string, dest: { parentId?: string }) => {
      const node = nodes.get(id)
      if (!node) throw new Error('not found')
      const from = nodes.get(node.parentId ?? '')
      if (from?.children) from.children = from.children.filter((childId) => childId !== id)
      node.parentId = dest.parentId
      if (dest.parentId) nodes.get(dest.parentId)?.children?.push(id)
      return asNode(node)
    }),
  }

  Object.assign(chrome, { bookmarks })
  return { nodes, bookmarks }
}

describe('collection chrome folders', () => {
  beforeEach(() => {
    resetChromeMockStorage()
    installBookmarkMock()
    vi.mocked(chrome.permissions.contains).mockImplementation(async () => true as never)
    vi.mocked(chrome.permissions.request).mockImplementation(async () => true as never)
  })

  it('creates a bookmarks-bar folder for a collection and puts the page inside it', async () => {
    const workspace = parseBookmarkWorkspace(undefined)
    const next = await saveBookmarkToCollection(workspace, 'development', 'React', 'https://react.dev/')
    expect(next).toBeTruthy()
    const folderId = next!.collections.development.folderId
    expect(folderId).toBeTruthy()
    const folder = (await chrome.bookmarks.get(folderId!))[0]
    expect(folder.title).toBe('Development')
    expect(folder.parentId).toBe('1')
    const children = await chrome.bookmarks.getChildren(folderId!)
    expect(children).toEqual([
      expect.objectContaining({ title: 'React', url: 'https://react.dev/', parentId: folderId }),
    ])
    expect(next!.collections.development.bookmarkIds).toHaveLength(1)
  })

  it('reuses an existing collection folder instead of creating a second one', async () => {
    const first = await ensureCollectionFolder({ name: 'Design' })
    const second = await ensureCollectionFolder({ name: 'Design', folderId: first })
    expect(second).toBe(first)
    const created = vi.mocked(chrome.bookmarks.create).mock.calls.filter((call) => !call[0].url)
    expect(created).toHaveLength(1)
  })

  it('creates a unique New folder and saves the bookmark inside it', async () => {
    await chrome.bookmarks.create({ parentId: '1', title: 'New folder' })
    const workspace = parseBookmarkWorkspace(undefined)
    const next = await saveBookmarkToNewFolder(workspace, 'Docs', 'https://docs.test/', 'New folder')
    const collection = Object.values(next.collections).find((item) => item.folderId && item.name.startsWith('New folder'))
    expect(collection?.name).toBe('New folder (2)')
    const children = await chrome.bookmarks.getChildren(collection!.folderId!)
    expect(children[0]).toEqual(expect.objectContaining({ url: 'https://docs.test/', parentId: collection!.folderId }))
  })

  it('labels the context menu Bookmarks and includes New folder', async () => {
    const create = vi.fn()
    buildBookmarkMenus(create)
    await vi.waitFor(() => {
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'toolbox.bookmarks.collection.development', title: 'Development' }),
      )
    })
    expect(getChromeMessage('contextMenuBookmarksParent')).toBe('Bookmarks')
    expect(getChromeMessage('contextMenuBookmarksOpen')).toBe('Open Bookmarks')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_PARENT, title: 'Bookmarks' }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_OPEN, title: 'Open Bookmarks' }))
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ id: BM_COLLECTION_NEW, parentId: BM_COLLECTION, title: 'New folder' }),
    )
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_COLLECTION_SEP, type: 'separator' }))
  })

  it('adds the current page inside the chosen collection folder from the context menu', async () => {
    await handleBookmarkMenuClick(
      'toolbox.bookmarks.collection.development',
      { menuItemId: 'toolbox.bookmarks.collection.development', pageUrl: 'https://react.dev/' } as chrome.contextMenus.OnClickData,
      { id: 1, title: 'React', url: 'https://react.dev/' } as chrome.tabs.Tab,
    )
    const stored = await chrome.storage.local.get(STORAGE_KEYS.bookmarkWorkspace)
    const workspace = parseBookmarkWorkspace(stored[STORAGE_KEYS.bookmarkWorkspace])
    const folderId = workspace.collections.development.folderId
    expect(folderId).toBeTruthy()
    const children = await chrome.bookmarks.getChildren(folderId!)
    expect(children[0]).toEqual(expect.objectContaining({ url: 'https://react.dev/', parentId: folderId }))
  })

  it('creates a chrome folder from New folder and saves the page inside it', async () => {
    await handleBookmarkMenuClick(
      BM_COLLECTION_NEW,
      { menuItemId: BM_COLLECTION_NEW, pageUrl: 'https://example.com/' } as chrome.contextMenus.OnClickData,
      { id: 1, title: 'Example', url: 'https://example.com/' } as chrome.tabs.Tab,
    )
    const stored = await chrome.storage.local.get(STORAGE_KEYS.bookmarkWorkspace)
    const workspace = parseBookmarkWorkspace(stored[STORAGE_KEYS.bookmarkWorkspace])
    const collection = Object.values(workspace.collections).find((item) => item.folderId)
    expect(collection?.name).toBe('New folder')
    const children = await chrome.bookmarks.getChildren(collection!.folderId!)
    expect(children[0]).toEqual(expect.objectContaining({ url: 'https://example.com/', parentId: collection!.folderId }))
  })
})
