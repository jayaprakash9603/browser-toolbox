import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  AppLoadingSkeleton,
  type AppLoadingSkeletonVariant,
} from '@/shared/components/AppLoadingSkeleton'

const variants: AppLoadingSkeletonVariant[] = [
  'home',
  'collection',
  'category',
  'settings',
  'tool',
]

describe('application loading skeleton', () => {
  it.each(variants)('exposes an accessible loading status for the %s layout', (variant) => {
    render(<AppLoadingSkeleton variant={variant} label="Loading" />)

    expect(screen.getByRole('status', { name: 'Loading' })).toHaveAttribute('aria-busy', 'true')
  })

  it('renders the home layout: greeting, four quick tiles, recent rows, favorites', () => {
    const { container } = render(<AppLoadingSkeleton variant="home" label="Loading" />)

    expect(container.querySelector('[data-home-skeleton]')).not.toBeNull()
    expect(container.querySelectorAll('[data-home-skeleton-quick] > div')).toHaveLength(4)
    expect(container.querySelectorAll('[data-home-skeleton-recent] .home-recent-link')).toHaveLength(4)
    expect(container.querySelector('[data-home-skeleton-favorites]')).not.toBeNull()
    expect(container.querySelector('[data-skeleton-grid]')).toBeNull()
  })

  it('keeps collection and category tool-grid skeletons', () => {
    const { container, rerender } = render(
      <AppLoadingSkeleton variant="collection" label="Loading" />,
    )
    expect(container.querySelectorAll('[data-skeleton-grid] > div')).toHaveLength(4)

    rerender(<AppLoadingSkeleton variant="category" label="Loading" />)
    expect(container.querySelectorAll('[data-skeleton-grid] > div')).toHaveLength(4)
  })
})

describe('first-paint boot shell', () => {
  it('matches the live home: header chrome, greeting, four quick actions, recent, favorites', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')

    expect(html).toContain('id="boot-shell"')
    expect(html).toContain('data-boot="welcome"')
    expect(html).toContain('data-boot="quick"')
    expect(html).toContain('data-boot="recent"')
    expect(html).toContain('data-boot="favorites"')
    expect(html.match(/data-boot-quick-tile/g)).toHaveLength(4)
    expect(html.match(/data-boot-recent-row/g)).toHaveLength(4)
    expect(html).toContain('Clipboard Manager')
    expect(html).toContain('Star a tool to pin it here.')
  })
})
