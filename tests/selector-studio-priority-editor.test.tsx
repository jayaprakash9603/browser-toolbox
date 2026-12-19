import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_POM_TEMPLATES, type SelectorCandidate } from '@/core/engines/selector-studio'
import { AttributePriorityEditor } from '@/features/selector-studio/components/AttributePriorityEditor'
import { Playground } from '@/features/selector-studio/components/Playground'
import { PomTemplatesEditor } from '@/features/selector-studio/components/PomTemplatesEditor'
import '@/features/selector-studio/i18n'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

afterEach(cleanup)

/** The playground's copy buttons use tooltips, so they need the provider the app mounts at the root. */
function renderWithTooltips(ui: ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>)
}

describe('attribute priority editor', () => {
  it('moves an attribute up and reports the new order', async () => {
    const onChange = vi.fn()
    render(<AttributePriorityEditor value={['data-testid', 'id', 'name']} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Move id up' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'data-testid', 'name'])
  })

  it('disables moving the first attribute up and the last one down', () => {
    render(<AttributePriorityEditor value={['data-testid', 'id']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Move data-testid up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move id down' })).toBeDisabled()
  })

  it('keeps at least one attribute', () => {
    render(<AttributePriorityEditor value={['id']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Remove id' })).toBeDisabled()
  })

  it('adds a valid attribute in lowercase and clears the field', async () => {
    const onChange = vi.fn()
    render(<AttributePriorityEditor value={['id']} onChange={onChange} />)
    const input = screen.getByRole('textbox', { name: 'Attribute to add to the priority list' })
    await userEvent.type(input, 'Data-QA')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'data-qa'])
    expect(input).toHaveValue('')
  })

  it('refuses a name that would break an XPath predicate, and says why', async () => {
    const onChange = vi.fn()
    render(<AttributePriorityEditor value={['id']} onChange={onChange} />)
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Attribute to add to the priority list' }),
      'a"b',
    )
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    expect(screen.getByText(/Use letters, digits/)).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('refuses a name that is already in the list', async () => {
    render(<AttributePriorityEditor value={['id']} onChange={vi.fn()} />)
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Attribute to add to the priority list' }),
      'ID',
    )
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    expect(screen.getByText('This attribute is already in the list.')).toBeInTheDocument()
  })
})

describe('page object template editor', () => {
  it('commits an edited template on blur, and leaves the other fields alone', () => {
    const onChange = vi.fn()
    render(<PomTemplatesEditor value={DEFAULT_POM_TEMPLATES} onChange={onChange} />)
    const group = screen.getByRole('group', { name: 'Protractor (JS)' })
    const click = within(group).getByLabelText('Click')

    fireEvent.change(click, { target: { value: 'CLICK ${lc}' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.blur(click)

    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_POM_TEMPLATES,
      jscs: { ...DEFAULT_POM_TEMPLATES.jscs, click: 'CLICK ${lc}' },
    })
  })

  it('resets only the language it belongs to', async () => {
    const edited = {
      ...DEFAULT_POM_TEMPLATES,
      javacs: { ...DEFAULT_POM_TEMPLATES.javacs, click: 'custom' },
    }
    const onChange = vi.fn()
    render(<PomTemplatesEditor value={edited} onChange={onChange} />)
    const group = screen.getByRole('group', { name: 'Selenium Java' })
    await userEvent.click(within(group).getByRole('button', { name: 'Reset to defaults' }))
    expect(onChange).toHaveBeenCalledWith({
      ...edited,
      javacs: { ...DEFAULT_POM_TEMPLATES.javacs },
    })
  })
})

const xpathCandidate: SelectorCandidate = {
  id: 'xpath:test://input[@id="user"]',
  kind: 'xpath',
  strategy: 'id',
  expression: '//input[@id="user"]',
  context: 'browser',
  uniqueness: 'unique',
  matchCount: 1,
  intendedMatched: true,
  syntaxValid: true,
  score: 80,
  reasons: [],
  warnings: [],
}

describe('playground: count, CSS equivalent and Selenium Java', () => {
  it('shows the match count, a CSS equivalent and a Java line for an XPath', () => {
    renderWithTooltips(
      <Playground candidate={xpathCandidate} onValidate={vi.fn()} onReset={vi.fn()} />,
    )
    expect(screen.getByText('1 match (unique)')).toBeInTheDocument()
    expect(screen.getByText('CSS equivalent:')).toBeInTheDocument()
    expect(
      screen.getByText(/WebElement ele = driver\.findElement\(By\.xpath\(/),
    ).toBeInTheDocument()
  })

  it('offers to use the CSS equivalent, and validates it as CSS', async () => {
    const onValidate = vi.fn()
    renderWithTooltips(
      <Playground candidate={xpathCandidate} onValidate={onValidate} onReset={vi.fn()} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Use as CSS' }))
    expect(onValidate).toHaveBeenCalledWith('css', expect.any(String))
  })

  it('hides the CSS row for CSS input, which has nothing to convert', () => {
    renderWithTooltips(
      <Playground
        candidate={{ ...xpathCandidate, id: 'css:test:#user', kind: 'css', expression: '#user' }}
        onValidate={vi.fn()}
        onReset={vi.fn()}
      />,
    )
    expect(screen.queryByText('CSS equivalent:')).not.toBeInTheDocument()
    expect(
      screen.getByText('WebElement ele = driver.findElement(By.cssSelector("#user"));'),
    ).toBeInTheDocument()
  })
})
