import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_ATTRIBUTE_PRIORITY, DEFAULT_POM_TEMPLATES } from '@/core/engines/selector-studio'
import { get } from '@/core/storage'
import { loadStudioStore } from '@/features/selector-studio/history'

vi.mock('@/core/storage', () => ({
  get: vi.fn(),
  set: vi.fn(),
}))

/** Stored settings as an older or partial save would hold them. */
function stored(settings: Record<string, unknown>) {
  vi.mocked(get).mockResolvedValue({ history: [], settings })
}

describe('selector studio settings load', () => {
  beforeEach(() => {
    vi.mocked(get).mockReset()
  })

  it('fills the LetXPath fields for a store saved before they existed', async () => {
    stored({ rankMode: 'shortest' })
    const { settings } = await loadStudioStore()
    expect(settings.rankMode).toBe('shortest')
    expect(settings.attributePriority).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
    expect(settings.pomTemplates).toEqual(DEFAULT_POM_TEMPLATES)
  })

  it('keeps a saved template and fills every other action and language from the defaults', async () => {
    stored({ pomTemplates: { jscs: { click: 'custom click' } } })
    const { settings } = await loadStudioStore()
    expect(settings.pomTemplates.jscs.click).toBe('custom click')
    expect(settings.pomTemplates.jscs.send).toBe(DEFAULT_POM_TEMPLATES.jscs.send)
    expect(settings.pomTemplates.javacs).toEqual(DEFAULT_POM_TEMPLATES.javacs)
  })

  it('keeps a blank template as saved, because the snippet falls back to the default itself', async () => {
    stored({ pomTemplates: { javacs: { text: '   ' } } })
    const { settings } = await loadStudioStore()
    expect(settings.pomTemplates.javacs.text).toBe('   ')
  })

  it('sanitizes a saved attribute priority', async () => {
    stored({ attributePriority: ['DATA-QA', 'id', 'bad"name', 'data-qa'] })
    const { settings } = await loadStudioStore()
    expect(settings.attributePriority).toEqual(['data-qa', 'id'])
  })

  it('hands out fresh arrays, so changing one load never changes the defaults', async () => {
    stored({})
    const first = await loadStudioStore()
    first.settings.attributePriority.push('extra')
    first.settings.pomTemplates.jscs.click = 'changed'

    stored({})
    const second = await loadStudioStore()
    expect(second.settings.attributePriority).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
    expect(second.settings.pomTemplates.jscs.click).toBe(DEFAULT_POM_TEMPLATES.jscs.click)
  })
})
