import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_ATTRIBUTE_PRIORITY,
  DEFAULT_POM_TEMPLATES,
  type SelectorCandidate,
  type SelectorSnapshot,
} from '@/core/engines/selector-studio'
import { SelectorStudioPanelView } from '@/features/selector-studio/components/SelectorStudioPanelView'
import { SelectorStudioView } from '@/features/selector-studio/components/SelectorStudioView'
import '@/features/selector-studio/i18n'
import type { SelectorStudioModel } from '@/features/selector-studio/useSelectorStudio'
import { TooltipProvider } from '@/shared/components/ui/tooltip'

function renderStudio(ui: ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>)
}

vi.mock('@/shared/hooks/useDeepLinkTab', async () => {
  const react = await import('react')
  return {
    useDeepLinkTab: (_key: string, _allowed: readonly string[], fallback: string) =>
      react.useState(fallback),
  }
})

const snapshot: SelectorSnapshot = {
  tag: 'button',
  id: 'login-button',
  classes: ['primary'],
  attributes: { 'data-testid': 'submit', type: 'submit' },
  text: 'Submit',
  ownText: 'Submit',
  parentChain: [
    {
      tag: 'form',
      id: 'login-form',
      classes: [],
      attributes: {},
      indexAmongSameTag: 1,
      indexAmongSiblings: 1,
    },
  ],
  indexAmongSameTag: 1,
  indexAmongSiblings: 1,
  label: null,
  previousSibling: null,
  nextSibling: null,
  namespaceURI: 'http://www.w3.org/1999/xhtml',
  isSvg: false,
  connected: true,
  shadowHosts: [],
  frame: { url: 'https://shop.example/checkout', sameOrigin: true, isTop: true },
  identityPath: '/html/body/form[1]/button[1]',
  idUnique: true,
  testIdUnique: true,
  pageUrl: 'https://shop.example/checkout',
}

const recommended: SelectorCandidate = {
  id: 'css:test-attribute:button[data-testid="submit"]',
  kind: 'css',
  strategy: 'test-attribute',
  expression: 'button[data-testid="submit"]',
  context: 'browser',
  uniqueness: 'unique',
  matchCount: 1,
  intendedMatched: true,
  syntaxValid: true,
  score: 88,
  reasons: ['Test attribute data-testid'],
  warnings: [],
}

const xpath: SelectorCandidate = {
  ...recommended,
  id: 'xpath:id://*[@id="login-button"]',
  kind: 'xpath',
  strategy: 'id',
  expression: '//*[@id="login-button"]',
}

function model(partial: Partial<SelectorStudioModel> = {}): SelectorStudioModel {
  return {
    snapshot,
    candidates: [recommended, xpath],
    groups: new Map([
      ['test-attribute', [recommended]],
      ['id', [xpath]],
    ]),
    active: recommended,
    setActive: vi.fn(),
    settings: {
      rankMode: 'stable',
      defaultFramework: 'playwright',
      autoHighlight: false,
      enabled: true,
      livePageSync: true,
      includeAxes: true,
      attributePriority: [...DEFAULT_ATTRIBUTE_PRIORITY],
      pomTemplates: DEFAULT_POM_TEMPLATES,
    },
    setRankMode: vi.fn(),
    setAttributePriority: vi.fn(),
    patchSettings: vi.fn(),
    history: [],
    setHistory: vi.fn(),
    pageUrl: snapshot.pageUrl,
    picking: false,
    analyzing: false,
    highlighting: false,
    stale: false,
    error: null,
    matchNotice: '1 matching elements',
    elementInspect: null,
    inspecting: false,
    pick: vi.fn(),
    reanalyze: vi.fn(),
    testCandidate: vi.fn(),
    verifyAllCandidates: vi.fn(),
    highlight: vi.fn(),
    highlightFor: vi.fn(),
    clearHighlight: vi.fn(),
    saveActive: vi.fn(),
    validateExpression: vi.fn(),
    updateHistoryEntry: vi.fn(),
    removeHistoryEntry: vi.fn(),
    restoreHistory: vi.fn(),
    clearSelection: vi.fn(),
    inspect: vi.fn(),
    client: {
      kind: 'side-panel',
      resolveTab: vi.fn(),
      startPicker: vi.fn(),
      cancelPicker: vi.fn(),
      readPicked: vi.fn(),
      subscribePicked: () => () => undefined,
      evaluate: vi.fn(),
      highlight: vi.fn(),
      clearHighlights: vi.fn(),
      evaluatePlaywright: vi.fn(),
      captureDollarZero: vi.fn(),
      inspectElement: vi.fn(),
      inspectCurrent: vi.fn(),
      onNavigated: () => () => undefined,
      onSelectionChanged: () => () => undefined,
    },
    ...partial,
  }
}

afterEach(cleanup)

describe('Selector Studio UI', () => {
  it('renders hub layout with primary selector and selectors tab', () => {
    renderStudio(<SelectorStudioView model={model()} />)
    expect(screen.getByRole('heading', { name: 'Selector Studio' })).toBeInTheDocument()
    expect(screen.getAllByText('button[data-testid="submit"]').length).toBeGreaterThan(0)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('does not show page-validation status when selectors are untested', () => {
    const untested = {
      ...recommended,
      uniqueness: 'unknown' as const,
      matchCount: null,
      intendedMatched: null,
      syntaxValid: null,
    }
    renderStudio(<SelectorStudioView model={model({ active: untested, candidates: [untested] })} pane />)
    expect(screen.queryByText(/could not validate/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/not yet tested/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/could not be verified/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/0 matching elements/i)).not.toBeInTheDocument()
  })

  it('shows unique match count in the results badge', () => {
    renderStudio(<SelectorStudioView model={model()} />)
    const badges = screen.getAllByTitle(/UNIQUE/i)
    expect(badges.length).toBeGreaterThan(0)
    expect(badges[0]).toHaveTextContent('Unique')
  })

  it('shows Playwright locators when Playwright output mode is selected', async () => {
    const user = userEvent.setup()
    const playwrightRow: SelectorCandidate = {
      ...recommended,
      id: 'utility:playwright:css:test',
      expression: 'page.locator("button[data-testid=\\"submit\\"]")',
      reasons: ['Playwright'],
      evaluateAs: { kind: 'css', expression: recommended.expression },
    }
    renderStudio(
      <SelectorStudioView model={model({ candidates: [recommended, xpath, playwrightRow] })} />,
    )
    await user.click(screen.getByRole('button', { name: /^Playwright$/i }))
    expect(screen.getByText('Playwright Locator')).toBeInTheDocument()
    expect(screen.getByText(/page\.locator/)).toBeInTheDocument()
    expect(screen.queryByText('Rel XPath')).not.toBeInTheDocument()
  })

  it('lists Selenium and Cypress when the Playwright framework menu opens', async () => {
    const user = userEvent.setup()
    const patchSettings = vi.fn()
    renderStudio(<SelectorStudioView model={model({ patchSettings })} />)
    await user.click(screen.getByRole('button', { name: /automation framework/i }))
    expect(await screen.findByRole('menuitem', { name: 'Selenium' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Cypress' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Puppeteer' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'WebdriverIO' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Selenium' }))
    expect(patchSettings).toHaveBeenCalledWith({ defaultFramework: 'selenium' })
  })

  it('re-runs batch verification from the toolbar play control', async () => {
    const user = userEvent.setup()
    const verifyAllCandidates = vi.fn()
    renderStudio(<SelectorStudioView model={model({ verifyAllCandidates })} />)
    await user.click(screen.getByRole('button', { name: /run verification/i }))
    expect(verifyAllCandidates).toHaveBeenCalled()
  })

  it('shows One Panel branding on the selectors footer', () => {
    renderStudio(<SelectorStudioView model={model()} />)
    expect(screen.getByText('One Panel · Selector Studio')).toBeInTheDocument()
  })

  it('exposes DOM relationships when an element is selected', () => {
    renderStudio(<SelectorStudioView model={model()} />)
    expect(screen.getByText(/DOM relationships/i)).toBeInTheDocument()
  })

  it('starts the picker from the hub toolbar', async () => {
    const user = userEvent.setup()
    const pick = vi.fn()
    renderStudio(<SelectorStudioView model={model({ pick })} />)
    await user.click(screen.getByRole('button', { name: /pick element/i }))
    expect(pick).toHaveBeenCalled()
  })

  it('shows XPath in the selectors table without tabs', () => {
    renderStudio(<SelectorStudioView model={model()} />)
    expect(screen.getAllByText('//*[@id="login-button"]').length).toBeGreaterThan(0)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('highlights from the side rail', async () => {
    const user = userEvent.setup()
    const highlight = vi.fn()
    renderStudio(<SelectorStudioView model={model({ highlight })} />)
    await user.click(screen.getByRole('button', { name: /highlight matches/i }))
    expect(highlight).toHaveBeenCalled()
  })

  it('opens settings in the side panel when the gear is clicked', async () => {
    const user = userEvent.setup()
    renderStudio(<SelectorStudioView model={model()} />)
    await user.click(screen.getByRole('button', { name: /^settings$/i }))
    expect(screen.getByText(/^Rank by$/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /close settings/i }))
    expect(screen.queryByText(/^Rank by$/i)).not.toBeInTheDocument()
  })

  it('saves history and restores a named locator', async () => {
    const user = userEvent.setup()
    const saveActive = vi.fn()
    const restoreHistory = vi.fn()
    renderStudio(
      <SelectorStudioView
        model={model({
          saveActive,
          restoreHistory,
          history: [
            {
              id: '1',
              at: 1,
              name: 'Checkout submit',
              pageUrl: 'https://shop.example/checkout',
              kind: 'css',
              expression: 'button[data-testid="submit"]',
              strategy: 'test-attribute',
              matchCount: 1,
              uniqueness: 'unique',
            },
          ],
        })}
      />,
    )
    await user.click(screen.getByRole('button', { name: /history/i }))
    expect(screen.getByText('Checkout submit')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(saveActive).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Use' }))
    expect(restoreHistory).toHaveBeenCalled()
  })

  it('opens the playground from the side rail', async () => {
    const user = userEvent.setup()
    renderStudio(<SelectorStudioView model={model()} />)
    await user.click(screen.getByRole('button', { name: /edit selector/i }))
    expect(screen.getByRole('dialog', { name: /selector playground/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^close$/i }))
    expect(screen.queryByRole('dialog', { name: /selector playground/i })).not.toBeInTheDocument()
  })

  it('works in dark theme and skips motion when reduced-motion is set', () => {
    document.documentElement.classList.add('dark')
    const media = window.matchMedia as unknown as ReturnType<typeof vi.fn>
    media.mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    renderStudio(<SelectorStudioView model={model()} />)
    expect(document.documentElement).toHaveClass('dark')
    expect(screen.getByRole('heading', { name: 'Selector Studio' })).toBeInTheDocument()
    document.documentElement.classList.remove('dark')
  })

  it('renders extension side panel as settings-only', () => {
    renderStudio(<SelectorStudioPanelView model={model()} />)
    expect(screen.getByLabelText(/studio enabled/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /pick element/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText(/devtools.*elements/i)).toBeInTheDocument()
  })

  it('renders DevTools Elements sidebar with selector hub', () => {
    renderStudio(<SelectorStudioView model={model()} pane />)
    expect(screen.queryByLabelText(/studio enabled/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getAllByText('button[data-testid="submit"]').length).toBeGreaterThan(0)
  })
})
