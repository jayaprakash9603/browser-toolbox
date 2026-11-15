import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { registerModules } from '@/modules'
import { toolRegistry } from '@/core/registry'
import { resetSettings, updateSettings } from '@/features/settings/settingsService'
import { ToolPage } from '@/shared/components/ToolPage'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

registerModules()

describe('tool page back navigation', () => {
  it('sends the clipboard manager directly home', () => {
    const tool = toolRegistry.get('clipboard.manager')!
    render(
      <TooltipProvider>
        <I18nextProvider i18n={i18n}>
          <ToolPage tool={tool} backTo="/">
            <div />
          </ToolPage>
        </I18nextProvider>
      </TooltipProvider>,
    )

    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '#/')
  })

  it('keeps category navigation as the default for other tools', () => {
    const tool = toolRegistry.get('text.analyzer')!
    render(
      <TooltipProvider>
        <I18nextProvider i18n={i18n}>
          <ToolPage tool={tool}>
            <div />
          </ToolPage>
        </I18nextProvider>
      </TooltipProvider>,
    )

    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '#/categories/develop-qa')
  })
})

describe('tool page search', () => {
  afterEach(async () => {
    await resetSettings()
  })

  it('puts search before About so it sits in front of the star', () => {
    const tool = toolRegistry.get('text.analyzer')!
    render(
      <TooltipProvider>
        <I18nextProvider i18n={i18n}>
          <ToolPage tool={tool}>
            <div />
          </ToolPage>
        </I18nextProvider>
      </TooltipProvider>,
    )

    const search = screen.getByRole('button', { name: 'Open command palette' })
    const about = screen.getByRole('button', { name: /^About / })
    const star = screen.getByRole('button', { name: /favorites/i })
    expect(search.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(about.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('hides the in-tool search icon when the app header is shown on tools', async () => {
    await updateSettings({ showToolAppHeader: true })
    const tool = toolRegistry.get('text.analyzer')!
    render(
      <TooltipProvider>
        <I18nextProvider i18n={i18n}>
          <ToolPage tool={tool}>
            <div />
          </ToolPage>
        </I18nextProvider>
      </TooltipProvider>,
    )

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Open command palette' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /^About / })).toBeInTheDocument()
  })
})

describe('tool page info', () => {
  it('keeps the description behind the info button', async () => {
    const tool = toolRegistry.get('text.analyzer')!
    render(
      <TooltipProvider>
        <I18nextProvider i18n={i18n}>
          <ToolPage tool={tool}>
            <div />
          </ToolPage>
        </I18nextProvider>
      </TooltipProvider>,
    )
    const description = i18n.t(`tools.${tool.id}.description`, {
      defaultValue: tool.description,
    })
    expect(screen.queryByText(description)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^About / }))
    expect(await screen.findByText(description)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy link to tool' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open in new tab' })).toBeInTheDocument()
  })
})
