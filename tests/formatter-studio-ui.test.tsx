import { useState, type ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { registerModules } from '@/modules'
import { toolRegistry } from '@/core/registry'
import { getWorkspaceForTool } from '@/core/registry/workspaces'
import { WorkspaceHost } from '@/features/workspace/WorkspaceHost'
import { WorkspaceContext, WorkspaceHeaderSlotContext } from '@/features/workspace/WorkspaceContext'
import { ToolPage } from '@/shared/components/ToolPage'
import { ToolSearchLayout } from '@/shared/components/ToolSearchLayout'
import { TooltipProvider } from '@/shared/components/ui/tooltip'
import FormatterStudioTool from '@/tools/developer/formatter-studio/Tool'

registerModules()

const HOST_ID = 'developer.formatter-studio'

function Providers({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </TooltipProvider>
  )
}

/** Mirrors the workspace header slot that WorkspaceHost provides to child tools. */
function SlotHost({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return (
    <WorkspaceHeaderSlotContext.Provider value={slot}>
      <div ref={setSlot} data-testid="workspace-slot" />
      {children}
    </WorkspaceHeaderSlotContext.Provider>
  )
}

describe('workspace host view header', () => {
  it('shows one workspace header with tabs and a search icon before About', async () => {
    const workspace = getWorkspaceForTool(HOST_ID)!
    const host = toolRegistry.get(HOST_ID)!
    render(
      <Providers>
        <WorkspaceHost workspace={workspace} activeToolId={HOST_ID}>
          <ToolPage tool={host}>
            <div>Host body</div>
          </ToolPage>
        </WorkspaceHost>
      </Providers>,
    )

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText('Host body')).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(workspace.views.length)
    const search = await screen.findByRole('button', { name: 'Open command palette' })
    const about = screen.getByRole('button', { name: /^About / })
    const star = screen.getByRole('button', { name: /favorites/i })
    expect(search.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(about.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps section tabs tight against the tool body', () => {
    const workspace = getWorkspaceForTool(HOST_ID)!
    const host = toolRegistry.get(HOST_ID)!
    render(
      <Providers>
        <WorkspaceHost workspace={workspace} activeToolId={HOST_ID}>
          <ToolPage tool={host}>
            <div>Host body</div>
          </ToolPage>
        </WorkspaceHost>
      </Providers>,
    )

    expect(classes(screen.getByRole('navigation'))).toContain('pb-1')
    expect(classes(screen.getByText('Host body').parentElement)).toContain('pt-2')
  })

  it('tightens the search header when nested in a workspace', () => {
    render(
      <Providers>
        <WorkspaceContext.Provider value="browser.toolkit">
          <ToolSearchLayout header={<label htmlFor="ws-search">Find</label>}>
            <input id="ws-search" />
          </ToolSearchLayout>
        </WorkspaceContext.Provider>
      </Providers>,
    )

    expect(classes(screen.getByText('Find').parentElement)).toContain('pt-2')
  })
})

function classes(node: Element | null) {
  return node?.className.split(/\s+/) ?? []
}

describe('workspace child tool header', () => {
  it('moves the tool actions into the workspace header slot', () => {
    const child = toolRegistry.get('developer.json-toolkit')!
    render(
      <Providers>
        <WorkspaceContext.Provider value={HOST_ID}>
          <SlotHost>
            <ToolPage tool={child}>
              <div>Child body</div>
            </ToolPage>
          </SlotHost>
        </WorkspaceContext.Provider>
      </Providers>,
    )

    const slot = screen.getByTestId('workspace-slot')
    const search = within(slot).getByRole('button', { name: 'Open command palette' })
    const about = within(slot).getByRole('button', { name: /^About / })
    const star = within(slot).getByRole('button', { name: /favorites/i })
    expect(search.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(about.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(slot).getByRole('button', { name: 'More options' })).toBeInTheDocument()
    expect(screen.getByText('Child body')).toBeInTheDocument()
  })
})

describe('formatter Detect page', () => {
  beforeAll(() => {
    Range.prototype.getClientRects = function getClientRects() {
      return [] as unknown as DOMRectList
    }
    Range.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        toJSON() {
          return this
        },
      }
    }
  })

  it('detects pasted JSON and lets the user choose another format', async () => {
    const user = userEvent.setup()
    render(
      <Providers>
        <FormatterStudioTool />
      </Providers>,
    )

    const editor = await screen.findByRole('textbox', { name: 'Paste or type content' })
    await user.click(editor)
    await user.paste('{"name":"One Panel"}')

    expect(await screen.findByText('JSON detected')).toBeInTheDocument()

    const formats = screen.getByRole('group', { name: 'Format' })
    expect(within(formats).getByRole('button', { name: 'JSON' })).toHaveAttribute('aria-pressed', 'true')

    const xml = within(formats).getByRole('button', { name: 'XML' })
    fireEvent.click(xml)
    expect(xml).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Open in XML' })).toBeEnabled()
  })

  it('fills a sample and clears the input', async () => {
    render(
      <Providers>
        <FormatterStudioTool />
      </Providers>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Sample' }))
    expect(await screen.findByRole('button', { name: /^Open in / })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryByRole('group', { name: 'Format' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled()
  })
})
