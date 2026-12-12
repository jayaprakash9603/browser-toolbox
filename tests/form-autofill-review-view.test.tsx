import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_FORM_MEMORY_STATE, type FormMemoryState } from '@/core/form-memory/model'
import { applyReviewCapture } from '@/core/form-memory/review'
import { ToastProvider } from '@/shared/components/toast/ToastProvider'
import '@/tools/productivity/form-autofill/i18n'
import { ReviewView } from '@/tools/productivity/form-autofill/ReviewView'

const MINUTE = 60_000

function reviewState(): FormMemoryState {
  const field = { key: 'text:name', label: 'Name', kind: 'text' as const, name: 'name' }
  let state = applyReviewCapture(
    DEFAULT_FORM_MEMORY_STATE,
    { url: 'https://a.test/form', title: 'Sign up', fields: [{ ...field, value: 'jayaprakash' }] },
    0,
  )
  state = applyReviewCapture(
    state,
    { url: 'https://a.test/form', title: 'Sign up', fields: [{ ...field, value: 'first_name' }] },
    10 * MINUTE,
  )
  return state
}

function reviewStateWithSecondPage(): FormMemoryState {
  return applyReviewCapture(
    reviewState(),
    {
      url: 'https://b.test/settings',
      title: 'Settings',
      fields: [
        {
          key: 'text:email',
          label: 'Email',
          kind: 'text',
          name: 'email',
          value: 'user@example.com',
        },
      ],
    },
    20 * MINUTE,
  )
}

function reviewStateWithFourHosts(): FormMemoryState {
  let state = reviewStateWithSecondPage()
  for (const [index, host] of ['c.test', 'd.test'].entries()) {
    state = applyReviewCapture(
      state,
      {
        url: `https://${host}/profile`,
        title: 'Profile',
        fields: [
          {
            key: 'text:name',
            label: 'Name',
            kind: 'text',
            name: 'name',
            value: `person-${index}`,
          },
        ],
      },
      (index + 3) * MINUTE,
    )
  }
  return state
}

function renderView(state: FormMemoryState) {
  let current = state
  const update = vi.fn(async (mutate: (value: FormMemoryState) => FormMemoryState) => {
    current = mutate(current)
    return current
  })
  render(
    <ToastProvider>
      <ReviewView
        state={state}
        update={update}
        currentUrl="https://a.test/form?x=1"
        autofillEnabled
        learnEnabled
      />
    </ToastProvider>,
  )
  return { update, result: () => current }
}

describe('form autofill review view', () => {
  it('lists every value entered for a field and saves the picked one globally', () => {
    const { update, result } = renderView(reviewState())

    expect(screen.getByText('a.test')).toBeInTheDocument()
    expect(screen.getByText('first_name')).toBeInTheDocument()
    expect(screen.getByText('jayaprakash')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /jayaprakash/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Make global' }))

    expect(update).toHaveBeenCalledTimes(1)
    expect(Object.values(result().global).map((field) => field.value)).toEqual(['jayaprakash'])
    expect(result().review).toEqual({})
  })

  it('starts field accordions open and lets the user collapse them', () => {
    renderView(reviewState())

    const toggle = screen.getByRole('button', { name: 'Collapse Name' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('first_name')).toBeInTheDocument()

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Expand Name' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByText('first_name')).not.toBeInTheDocument()
  })

  it('filters review entries by field names and page URLs', () => {
    renderView(reviewStateWithSecondPage())
    const search = screen.getByPlaceholderText('Search fields or URLs…')

    fireEvent.change(search, { target: { value: 'Email' } })
    expect(screen.getByText('user@example.com')).toBeInTheDocument()
    expect(screen.queryByText('first_name')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'b.test/settings' } })
    expect(screen.getByText('user@example.com')).toBeInTheDocument()
    expect(screen.queryByText('first_name')).not.toBeInTheDocument()
  })

  it('folds review data by host like the saved view', () => {
    renderView(reviewStateWithFourHosts())

    const currentHost = screen.getByRole('button', { name: 'Collapse a.test review data' })
    const foldedHost = screen.getByRole('button', { name: 'Expand d.test review data' })
    expect(currentHost).toHaveAttribute('aria-expanded', 'true')
    expect(foldedHost).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(foldedHost)
    expect(screen.getByRole('button', { name: 'Collapse d.test review data' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('shows an empty state when nothing waits for review', () => {
    renderView(DEFAULT_FORM_MEMORY_STATE)
    expect(screen.getByText('Nothing to review')).toBeInTheDocument()
  })
})
