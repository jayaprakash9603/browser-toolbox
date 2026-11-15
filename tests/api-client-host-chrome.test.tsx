import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SlotRenderContext } from 'postman-lite'

import {
  ApiClientHostChromeProvider,
  TOOLBOX_API_CLIENT_BRANDING,
  ToolboxApiClientHeaderSlot,
} from '@/features/api-client/apiClientHostChrome'

describe('toolbox API client host chrome', () => {
  it('hides the packaged Postman Lite header in Browser Toolbox only', () => {
    expect(TOOLBOX_API_CLIENT_BRANDING.hideHeader).toBe(true)
  })

  it('bridges import, export, settings and collections without rendering a second header', () => {
    const setImportOpen = vi.fn()
    const setSettingsOpen = vi.fn()
    const setWorkspaceTransfer = vi.fn()
    const setSidebarOpen = vi.fn()
    const onChromeReady = vi.fn()
    const { container } = render(
      <ApiClientHostChromeProvider value={onChromeReady}>
        <ToolboxApiClientHeaderSlot
          ctx={
            {
              setImportOpen,
              setSettingsOpen,
              setWorkspaceTransfer,
              setSidebarOpen,
            } as unknown as SlotRenderContext
          }
        />
      </ApiClientHostChromeProvider>,
    )

    expect(container).toBeEmptyDOMElement()
    expect(onChromeReady).toHaveBeenCalledTimes(1)
    const chrome = onChromeReady.mock.calls[0][0] as {
      openImport: () => void
      openExport: () => void
      openSettings: () => void
      openSidebar: () => void
    }
    chrome.openImport()
    chrome.openExport()
    chrome.openSettings()
    chrome.openSidebar()
    expect(setImportOpen).toHaveBeenCalledWith(true)
    expect(setWorkspaceTransfer).toHaveBeenCalledWith('export')
    expect(setSettingsOpen).toHaveBeenCalledWith(true)
    expect(setSidebarOpen).toHaveBeenCalledWith(true)
  })
})
