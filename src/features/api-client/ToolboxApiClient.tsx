import { useEffect, useMemo } from 'react'
import ApiClient, {
  consumePendingOpenRequest,
  createDefaultI18n,
  createExtensionAdapters,
  PENDING_OPEN_REQUEST_KEY,
  shadcnKit,
} from 'postman-lite'

import {
  ApiClientHostLifecycle,
  useToolboxApiClientAppearanceSync,
} from '@/features/api-client/ApiClientHostLifecycle'
import {
  ApiClientHostChromeProvider,
  TOOLBOX_API_CLIENT_BRANDING,
  ToolboxApiClientHeaderSlot,
  type ApiClientHostChrome,
} from '@/features/api-client/apiClientHostChrome'
import {
  API_CLIENT_STORAGE_KEY,
  createToolboxApiClientStorage,
} from '@/features/api-client/apiClientStorage'
import { buildApiClientTheme } from '@/features/api-client/build-api-client-theme'
import { usePostmanLiteStylesheet } from '@/features/api-client/usePostmanLiteStylesheet'
import type { ThemeMode } from '@/features/settings/settingsService'
import { useToast } from '@/shared/components/toast/useToast'
import { useSettings } from '@/shared/hooks/useSettings'
import { DEFAULT_PALETTE } from '@/shared/lib/theme/palettes'

const HOST_APPEARANCE_NOTE = (
  <p className="text-xs text-muted-foreground">
    Theme and color palette follow One Panel Settings → Appearance.
  </p>
)

export function ToolboxApiClient({
  onChromeReady,
}: {
  onChromeReady?: (chrome: ApiClientHostChrome) => void
} = {}) {
  usePostmanLiteStylesheet()
  useEffect(() => {
    void consumePendingOpenRequest()
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && changes[PENDING_OPEN_REQUEST_KEY]) void consumePendingOpenRequest()
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [])
  const toast = useToast()
  const notify = toast.show
  const settings = useSettings()
  const themeMode: ThemeMode = settings?.theme ?? 'system'
  const palette = settings?.palette ?? DEFAULT_PALETTE

  const adapters = useMemo(
    () => ({
      ...createExtensionAdapters(createDefaultI18n(), {
        folderStorage: 'none',
      }),
      storage: createToolboxApiClientStorage(),
      userNotify: {
        show: (message: string, options?: { variant?: 'error' | 'info' | 'success' }) => {
          notify(message, {
            variant: options?.variant === 'error' ? 'error' : options?.variant ?? 'info',
          })
        },
      },
    }),
    [notify],
  )

  const theme = useMemo(() => buildApiClientTheme(themeMode, palette), [themeMode, palette])
  const appearanceSync = useToolboxApiClientAppearanceSync(themeMode)
  const hostEffects = useMemo(() => <ApiClientHostLifecycle />, [])
  const settingsExtras = useMemo(() => HOST_APPEARANCE_NOTE, [])

  return (
    <ApiClientHostChromeProvider value={onChromeReady ?? null}>
      <ApiClient
        embedded
        appearanceControlledByHost
        adapters={adapters}
        uiKit={shadcnKit}
        theme={theme}
        appearanceSync={appearanceSync}
        hostEffects={hostEffects}
        locale="en"
        storageNamespace={API_CLIENT_STORAGE_KEY}
        persistSidebarState={false}
        defaultSidebarOpen={false}
        settingsExtras={settingsExtras}
        branding={TOOLBOX_API_CLIENT_BRANDING}
        slots={{ header: ToolboxApiClientHeaderSlot }}
      />
    </ApiClientHostChromeProvider>
  )
}
