import { describe, expect, it } from 'vitest'

import { getExtensionName, getChromeMessage } from '@/core/i18n/chromeMessages'

describe('chrome extension messages', () => {
  it('reads extName from chrome.i18n when available', () => {
    expect(getExtensionName()).toBe('One Panel')
    expect(getChromeMessage('contextMenuOpen')).toBe('Open One Panel')
    expect(getChromeMessage('contextMenuDraw')).toBe('Draw on this page')
    expect(getChromeMessage('drawLibraryAddedOne')).toBe(
      'Added 1 item to Draw. Open the library panel to use this shape.',
    )
    expect(getChromeMessage('drawLibraryAddedOther')).toBe(
      'Added {count} items to Draw. Open the library panel to use these shapes.',
    )
    expect(getChromeMessage('recorderRegionLiveLabel')).toBe('Recording this region · drag to move')
    expect(getChromeMessage('contextMenuRecordRegion')).toBe('Selected region')
  })
})
