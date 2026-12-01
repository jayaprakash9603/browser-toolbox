import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import AllToolsPage from '@/app/pages/AllToolsPage'
import { RouterProvider } from '@/app/router'
import { TooltipProvider } from '@/shared/components/ui/tooltip'
import { registerModules } from '@/modules'
import { resetChromeMockStorage } from './setup'

registerModules()

afterEach(() => {
  cleanup()
  resetChromeMockStorage()
})

function renderCatalog() {
  window.location.hash = '#/tools'
  return render(
    <TooltipProvider>
      <RouterProvider>
        <AllToolsPage />
      </RouterProvider>
    </TooltipProvider>,
  )
}

describe('All tools catalog', () => {
  it('shows wrapping category names, view modes, and full tool titles', async () => {
    renderCatalog()

    expect(await screen.findByRole('heading', { name: 'All tools' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Category Deck' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Categories' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compact' })).toBeInTheDocument()

    const productivity = await screen.findByRole('button', { name: /Productivity & Browser/ })
    expect(productivity.className).not.toMatch(/truncate/)
    expect(productivity).toHaveTextContent('Productivity & Browser')

    const clipboard = await screen.findByRole('heading', { name: 'Clipboard Manager' })
    expect(clipboard.className).not.toMatch(/truncate/)
  }, 20_000)

  it('hides descriptions in compact view', async () => {
    const user = userEvent.setup()
    renderCatalog()

    const az = await screen.findByRole('button', { name: 'A–Z' })
    if (az.getAttribute('aria-pressed') !== 'true') {
      await user.click(az)
    }

    const ad = await screen.findByRole('heading', { name: 'Ad Blocker' })
    const card = ad.closest('article')
    expect(card?.querySelector('.catalog-card-desc')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Compact' }))
    expect(card?.querySelector('.catalog-card-desc')).toBeNull()
  }, 20_000)
})
