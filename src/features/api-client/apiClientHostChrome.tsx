import { createContext, useContext, useEffect } from 'react'
import type { SlotRenderContext } from 'postman-lite'

export type ApiClientHostChrome = {
  openImport: () => void
  openExport: () => void
  openSettings: () => void
  openSidebar: () => void
}

const ApiClientHostChromeContext = createContext<((chrome: ApiClientHostChrome) => void) | null>(
  null,
)

export const ApiClientHostChromeProvider = ApiClientHostChromeContext.Provider

export const TOOLBOX_API_CLIENT_BRANDING = { hideHeader: true } as const

export function ToolboxApiClientHeaderSlot({ ctx }: { ctx: SlotRenderContext }) {
  const onChromeReady = useContext(ApiClientHostChromeContext)

  useEffect(() => {
    onChromeReady?.({
      openImport: () => ctx.setImportOpen(true),
      openExport: () => ctx.setWorkspaceTransfer('export'),
      openSettings: () => ctx.setSettingsOpen(true),
      openSidebar: () => ctx.setSidebarOpen(true),
    })
  }, [
    onChromeReady,
    ctx.setImportOpen,
    ctx.setSettingsOpen,
    ctx.setWorkspaceTransfer,
    ctx.setSidebarOpen,
  ])

  return null
}
