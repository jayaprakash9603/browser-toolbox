// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApplicationListView } from '@/tools/career/job-assistant/ApplicationListView'
import { KanbanBoard } from '@/tools/career/job-assistant/KanbanBoard'
import type { ApplicationRow } from '@/tools/career/job-assistant/api'

vi.mock('@/tools/career/job-assistant/api', () => ({
  useTransitionApplication: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

const sample: ApplicationRow = {
  id: 'app-1',
  title: 'Staff Engineer',
  company_name: 'Acme',
  status: 'applied',
  job_id: 'job-1',
  company_id: 'co-1',
  applied_at: '2026-01-15T00:00:00Z',
  portal_name: 'LinkedIn',
  created_at: '2026-01-15T00:00:00Z',
  updated_at: '2026-01-15T00:00:00Z',
}

function stubMinWidth(minPx: number) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes(`min-width: ${minPx}px`) ? true : query.includes('min-width:') ? false : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

describe('Job Assistant responsive surfaces', () => {
  afterEach(() => {
    cleanup()
  })

  it('uses a single-stage Focus board below 768px', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    render(<KanbanBoard applications={[sample]} onSelect={() => undefined} />)
    expect(screen.getByRole('button', { name: /Filters/ })).toBeInTheDocument()
    expect(screen.getByText('Staff Engineer')).toBeInTheDocument()
    expect(screen.queryAllByText('Drop here')).toHaveLength(0)
  })

  it('mounts all nine Kanban columns from 768px up', () => {
    stubMinWidth(768)
    render(<KanbanBoard applications={[sample]} onSelect={() => undefined} />)
    expect(screen.getByRole('button', { name: /Filters/ })).toBeInTheDocument()
    expect(screen.getAllByText('Drop here')).toHaveLength(8)
    expect(screen.getByText('Staff Engineer')).toBeInTheDocument()
  })

  it('renders list cards and a wide table for md+ CSS', () => {
    render(<ApplicationListView applications={[sample]} onSelect={() => undefined} />)
    expect(screen.getByRole('table')).toHaveClass('min-w-[760px]')
    expect(screen.getByRole('button', { name: 'Open Staff Engineer' })).toBeInTheDocument()
    expect(screen.getAllByText('Staff Engineer').length).toBeGreaterThan(1)
  })

  it('moves a card with the keyboard stage menu', async () => {
    const user = userEvent.setup()
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    render(<KanbanBoard applications={[sample]} onSelect={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Move stage' }))
    expect(screen.getByRole('menuitem', { name: /Saved/ })).toBeInTheDocument()
  })
})
