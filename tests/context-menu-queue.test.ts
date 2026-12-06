import { beforeEach, describe, expect, it, vi } from 'vitest'

import { enqueueContextMenuRebuild } from '@/chrome/background/contextMenus'

vi.mock('@/chrome/context-menu/menuTree', () => ({
  buildMenuItems: () => [],
}))

vi.mock('@/chrome/background/imageConvert', () => ({
  buildImageConvertMenus: vi.fn(async () => {
    throw new Error('image convert menus failed')
  }),
}))

vi.mock('@/chrome/background/pip', () => ({
  buildPipMenus: vi.fn(async () => {
    /* pip ok */
  }),
}))

vi.mock('@/chrome/background/sites/whatsappAnalytics', () => ({
  buildChatPulseMenus: vi.fn(async () => {
    /* chat pulse ok */
  }),
}))

describe('context menu rebuild queue', () => {
  beforeEach(() => {
    chrome.contextMenus.removeAll = vi.fn(async () => undefined)
    chrome.contextMenus.create = vi.fn((_props, cb) => cb?.())
    Object.assign(chrome.runtime, { lastError: undefined })
  })

  it('runs concurrent rebuilds sequentially and continues after a builder fails', async () => {
    const { buildPipMenus } = await import('@/chrome/background/pip')
    const { buildChatPulseMenus } = await import('@/chrome/background/sites/whatsappAnalytics')

    await Promise.all([enqueueContextMenuRebuild(), enqueueContextMenuRebuild()])
    await enqueueContextMenuRebuild()

    expect(chrome.contextMenus.removeAll).toHaveBeenCalled()
    expect(buildPipMenus).toHaveBeenCalled()
    expect(buildChatPulseMenus).toHaveBeenCalled()
  })

  it('coalesces a rebuild requested while the current build is still running', async () => {
    const { buildPipMenus } = await import('@/chrome/background/pip')
    let release!: () => void
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    vi.mocked(buildPipMenus).mockImplementationOnce(() => blocked)

    const first = enqueueContextMenuRebuild()
    await vi.waitFor(() => expect(chrome.contextMenus.removeAll).toHaveBeenCalledTimes(1))
    const second = enqueueContextMenuRebuild()

    expect(chrome.contextMenus.removeAll).toHaveBeenCalledTimes(1)
    release()
    await Promise.all([first, second])

    expect(chrome.contextMenus.removeAll).toHaveBeenCalledTimes(2)
  })

  it('puts Mobile Simulator next to Open One Panel so a page right-click can open the overlay', async () => {
    await enqueueContextMenuRebuild()
    const created = vi.mocked(chrome.contextMenus.create).mock.calls.map(([properties]) => properties)
    const ids = created.map((item) => item?.id)
    expect(ids).toContain('toolbox.simulator')
    expect(ids.indexOf('toolbox.simulator')).toBe(ids.indexOf('toolbox.open') + 1)
    expect(ids).toContain('toolbox.draw')
    expect(ids.indexOf('toolbox.draw')).toBe(ids.indexOf('toolbox.simulator') + 1)
    expect(ids).toContain('toolbox.webNotes.toggle')
    expect(ids.indexOf('toolbox.webNotes.toggle')).toBe(ids.indexOf('toolbox.draw') + 1)
    expect(created.find((item) => item?.id === 'toolbox.simulator')?.contexts).toEqual(['all'])
    expect(ids).not.toContain('toolbox.download')
    expect(ids).not.toContain('toolbox.history')
  })
})
