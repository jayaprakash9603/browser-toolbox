import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import { useEffect } from 'react'

import i18n from '@/i18n'
import { registerModules } from '@/modules'
import { TooltipProvider } from '@/shared/components/ui/tooltip'
import type { ApiClientHostChrome } from '@/features/api-client/apiClientHostChrome'

const chrome = vi.hoisted(
  (): ApiClientHostChrome => ({
    openImport: vi.fn(),
    openExport: vi.fn(),
    openSettings: vi.fn(),
    openSidebar: vi.fn(),
  }),
)

vi.mock('@/features/api-client/ToolboxApiClient', () => ({
  ToolboxApiClient: ({
    onChromeReady,
  }: {
    onChromeReady?: (next: ApiClientHostChrome) => void
  }) => {
    useEffect(() => {
      onChromeReady?.(chrome)
    }, [onChromeReady])
    return <div data-testid="postman-lite-api-client">Postman Lite</div>
  },
}))

import ApiRequestBuilderTool from '@/tools/api/request-builder/Tool'

registerModules()
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderTool() {
  return render(
    <I18nextProvider i18n={i18n}>
      <TooltipProvider>
        <ApiRequestBuilderTool />
      </TooltipProvider>
    </I18nextProvider>,
  )
}

describe('API Request Builder', () => {
  it('renders a single tool header without a second API Client bar', () => {
    renderTool()
    expect(screen.getByRole('heading', { name: 'API Request Builder' })).toBeInTheDocument()
    expect(screen.getByTestId('postman-lite-api-client')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'API Client' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export workspace' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'API Client Settings' })).not.toBeInTheDocument()
  })

  it('puts import, export and one API client settings item in the more-options menu', async () => {
    const user = userEvent.setup()
    renderTool()
    await user.click(screen.getByRole('button', { name: 'More options' }))
    expect(screen.queryByRole('menuitem', { name: 'Collections' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /^Settings$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'API client settings' })).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: 'Import' }))
    expect(chrome.openImport).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(screen.getByRole('menuitem', { name: 'Export' }))
    expect(chrome.openExport).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(screen.getByRole('menuitem', { name: 'API client settings' }))
    expect(chrome.openSettings).toHaveBeenCalledTimes(1)
  })
})
