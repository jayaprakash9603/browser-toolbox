import { useCallback, useMemo, useRef, useState } from 'react'
import { DownloadIcon, FolderIcon, SettingsIcon, UploadIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { type ApiClientHostChrome } from '@/features/api-client/apiClientHostChrome'
import { ToolboxApiClient } from '@/features/api-client/ToolboxApiClient'
import { ToolPage, type ToolPageMenuItem } from '@/shared/components/ToolPage'
import { useApiTool } from '../_shared'

export default function ApiRequestBuilderTool() {
  const tool = useApiTool('api.request-builder')
  const { t } = useTranslation()
  const chromeRef = useRef<ApiClientHostChrome | null>(null)
  const [chromeReady, setChromeReady] = useState(false)

  const onChromeReady = useCallback((chrome: ApiClientHostChrome) => {
    chromeRef.current = chrome
    setChromeReady(true)
  }, [])

  const menuItems = useMemo<ToolPageMenuItem[]>(() => {
    if (!chromeReady) return []
    return [
      {
        id: 'import',
        label: t('apiClient.import'),
        icon: UploadIcon,
        onSelect: () => chromeRef.current?.openImport(),
      },
      {
        id: 'export',
        label: t('apiClient.export'),
        icon: DownloadIcon,
        onSelect: () => chromeRef.current?.openExport(),
      },
      {
        id: 'collections',
        label: t('apiClient.collections'),
        icon: FolderIcon,
        onSelect: () => chromeRef.current?.openSidebar(),
      },
      {
        id: 'api-settings',
        label: t('apiClient.settings'),
        icon: SettingsIcon,
        onSelect: () => chromeRef.current?.openSettings(),
      },
    ]
  }, [chromeReady, t])

  return (
    <ToolPage
      tool={tool}
      menuItems={menuItems}
      contentClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-0"
    >
      <div className="flex h-full min-h-0 flex-1 flex-col">
        <ToolboxApiClient onChromeReady={onChromeReady} />
      </div>
    </ToolPage>
  )
}
