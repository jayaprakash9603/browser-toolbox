import { normalizeBaseUrl } from '@/core/backend/url'
import { get, set } from '@/core/storage'

export { normalizeBaseUrl }

export const BACKEND_SETTINGS_KEY = 'backend.settings'

export interface BackendStoredSettings {
  baseUrl: string | null
  disabledModules: string[]
}

export const DEFAULT_BACKEND_SETTINGS: BackendStoredSettings = {
  baseUrl: null,
  disabledModules: [],
}

export async function readBackendSettings(): Promise<BackendStoredSettings> {
  const stored = await get<Partial<BackendStoredSettings>>(BACKEND_SETTINGS_KEY)
  return {
    ...DEFAULT_BACKEND_SETTINGS,
    ...stored,
    disabledModules: stored?.disabledModules ? [...stored.disabledModules] : [],
  }
}

export async function writeBackendSettings(
  patch: Partial<BackendStoredSettings>,
): Promise<BackendStoredSettings> {
  const current = await readBackendSettings()
  const next: BackendStoredSettings = {
    ...current,
    ...patch,
    disabledModules: patch.disabledModules ? [...patch.disabledModules] : current.disabledModules,
  }
  await set(BACKEND_SETTINGS_KEY, next)
  return next
}