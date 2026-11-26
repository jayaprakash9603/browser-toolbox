import {
  DEFAULT_CONFIDENCE_WEIGHTS,
  DEFAULT_DETECTION_SETTINGS,
  type DetectionSettings,
} from './types'

export const JOB_DETECTOR_SETTINGS_KEY = 'job_detector_settings_v1'

export function normalizeDetectionSettings(raw: unknown): DetectionSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DETECTION_SETTINGS }
  const obj = raw as Partial<DetectionSettings>
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_DETECTION_SETTINGS.enabled,
    showInPageIndicator:
      typeof obj.showInPageIndicator === 'boolean'
        ? obj.showInPageIndicator
        : DEFAULT_DETECTION_SETTINGS.showInPageIndicator,
    promptOnWeakSignal:
      typeof obj.promptOnWeakSignal === 'boolean'
        ? obj.promptOnWeakSignal
        : DEFAULT_DETECTION_SETTINGS.promptOnWeakSignal,
    desktopNotifications:
      typeof obj.desktopNotifications === 'boolean'
        ? obj.desktopNotifications
        : DEFAULT_DETECTION_SETTINGS.desktopNotifications,
    aiClassificationEnabled:
      typeof obj.aiClassificationEnabled === 'boolean'
        ? obj.aiClassificationEnabled
        : DEFAULT_DETECTION_SETTINGS.aiClassificationEnabled,
    customPortals: Array.isArray(obj.customPortals) ? obj.customPortals : [],
    blockedDomains: Array.isArray(obj.blockedDomains)
      ? obj.blockedDomains.filter((item): item is string => typeof item === 'string')
      : [],
    weights: {
      ...DEFAULT_CONFIDENCE_WEIGHTS,
      ...(obj.weights && typeof obj.weights === 'object' ? obj.weights : {}),
    },
  }
}

export async function loadDetectionSettings(): Promise<DetectionSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return { ...DEFAULT_DETECTION_SETTINGS }
  }
  const stored = await chrome.storage.local.get(JOB_DETECTOR_SETTINGS_KEY)
  return normalizeDetectionSettings(stored[JOB_DETECTOR_SETTINGS_KEY])
}

export async function saveDetectionSettings(
  patch: Partial<DetectionSettings>,
): Promise<DetectionSettings> {
  const current = await loadDetectionSettings()
  const merged = normalizeDetectionSettings({
    ...current,
    ...patch,
    weights: { ...current.weights, ...(patch.weights ?? {}) },
  })
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [JOB_DETECTOR_SETTINGS_KEY]: merged })
  }
  return merged
}
