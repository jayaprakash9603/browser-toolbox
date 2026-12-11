import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BM_COLLECTION,
  BM_COLLECTION_NEW,
  BM_COLLECTION_SEP,
  BM_FAVORITE,
  BM_OPEN,
  BM_PAGE,
  BM_PARENT,
  BM_READING,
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

function developmentWorkspace() {
  return {
    ...parseBookmarkWorkspace(undefined),
    collections: { development: { id: 'development', name: 'Development', icon: 'code', color: 'indigo', bookmarkIds: [] } },
  } as ReturnType<typeof parseBookmarkWorkspace>
}

describe('collection chrome folders', () => {
  beforeEach(() => {
    resetChromeMockStorage()
    installBookmarkMock()
    vi.mocked(chrome.permissions.contains).mockImplementation(async () => true as never)
    vi.mocked(chrome.permissions.request).mockImplementation(async () => true as never)
  })

  it('creates a bookmarks-bar folder for a collection and puts the page inside it', async () => {
    const workspace = developmentWorkspace()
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

  it('labels the context menu Bookmarks without Save page or Add to reading list', async () => {
    const create = vi.fn()
    buildBookmarkMenus(create)
    await vi.waitFor(() => {
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: 'toolbox.bookmarks.into.1' }))
    })
    expect(getChromeMessage('contextMenuBookmarksParent')).toBe('Bookmarks')
    expect(getChromeMessage('contextMenuBookmarksOpen')).toBe('Open Bookmarks')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_PARENT, title: 'Bookmarks' }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_OPEN, title: 'Open Bookmarks' }))
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ id: BM_COLLECTION_NEW, parentId: BM_COLLECTION, title: 'New folder' }),
    )
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: BM_COLLECTION_SEP, type: 'separator' }))
    expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ id: BM_PAGE }))
    expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ id: BM_READING }))
  })

  it('lists every Chrome bookmark folder under Add to collection', async () => {
    await chrome.bookmarks.create({ parentId: '1', title: 'Design' })
    await chrome.bookmarks.create({ parentId: '1', title: 'Development' })
    const work = await chrome.bookmarks.create({ parentId: '1', title: 'Work' })
    await chrome.bookmarks.create({ parentId: work.id, title: 'Client' })
    for (const name of ['Docs', 'Finance', 'Learning', 'News', 'Personal', 'Reference']) {
      await chrome.bookmarks.create({ parentId: '1', title: name })
    }
    const create = vi.fn()
    buildBookmarkMenus(create)
    await vi.waitFor(() => {
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Bookmarks bar › Work › Client' }),
      )
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bookmarks bar' }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bookmarks bar › Design' }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bookmarks bar › Development' }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bookmarks bar › Reference' }))
    const into = create.mock.calls
      .map(([properties]) => properties)
      .filter((item) => String(item?.id ?? '').startsWith('toolbox.bookmarks.into.'))
    expect(into.length).toBeGreaterThanOrEqual(11)
  })

  it('adds the current page inside the chosen collection folder from the context menu', async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.bookmarkWorkspace]: developmentWorkspace() })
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

  it('saves the current page into an existing Chrome bookmark folder', async () => {
    const folder = await chrome.bookmarks.create({ parentId: '1', title: 'Design' })
    await handleBookmarkMenuClick(
      `toolbox.bookmarks.into.${folder.id}`,
      { menuItemId: `toolbox.bookmarks.into.${folder.id}`, pageUrl: 'https://react.dev/' } as chrome.contextMenus.OnClickData,
      { id: 1, title: 'React', url: 'https://react.dev/' } as chrome.tabs.Tab,
    )
    const children = await chrome.bookmarks.getChildren(folder.id)
    expect(children[0]).toEqual(expect.objectContaining({ url: 'https://react.dev/', parentId: folder.id }))
  })

  it('opens the Bookmarks tool from Open Bookmarks', async () => {
    vi.mocked(chrome.sidePanel.open).mockClear()
    await handleBookmarkMenuClick(
      BM_OPEN,
      { menuItemId: BM_OPEN } as chrome.contextMenus.OnClickData,
      { id: 4, windowId: 2, title: 'Example' } as chrome.tabs.Tab,
    )
    expect(chrome.sidePanel.open).toHaveBeenCalledWith({ tabId: 4 })
    expect(await chrome.storage.session.get('toolbox.routeIntent')).toEqual({
      'toolbox.routeIntent': '/tools/productivity/bookmarks',
    })
  })

  it('stars the current page from Add to favorites', async () => {
    await handleBookmarkMenuClick(
      BM_FAVORITE,
      { menuItemId: BM_FAVORITE, pageUrl: 'https://react.dev/' } as chrome.contextMenus.OnClickData,
      { id: 1, title: 'React', url: 'https://react.dev/' } as chrome.tabs.Tab,
    )
    const matches = await chrome.bookmarks.search({ url: 'https://react.dev/' })
    expect(matches[0]?.url).toBe('https://react.dev/')
    const stored = await chrome.storage.local.get(STORAGE_KEYS.bookmarkWorkspace)
    const workspace = parseBookmarkWorkspace(stored[STORAGE_KEYS.bookmarkWorkspace])
    expect(workspace.items[matches[0]!.id]?.favorite).toBe(true)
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
