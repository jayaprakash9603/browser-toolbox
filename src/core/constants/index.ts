export const STORAGE_VERSION = 1

export const STORAGE_KEYS = {
  settings: 'settings',
  /** Optional pluggable backend URL and encrypted refresh token payload (never the access token). */
  backend: 'backend',
  favorites: 'favorites',
  recentTools: 'recentTools',
  clipboardHistory: 'clipboardHistory',
  adblock: 'adblock',
  adblockTotals: 'adblockTotals',
  /** Session-only live totals (not broadcast to content scripts). */
  adblockTotalsLive: 'adblockTotalsLive',
  /** Session mirror of redirect traces (background only). */
  redirectTraceSession: 'redirectTraceSession',
  /** Session-only tab leases for the Redirect Tracer's active panel sessions. */
  redirectTraceActive: 'redirectTraceActive',
  protection: 'protection',
  protectionStats: 'protectionStats',
  protectionRulesVersion: 'protectionRulesVersion',
  protectionRedirectLog: 'protectionRedirectLog',
  youtubeEnhancer: 'youtubeEnhancer',
  whatsappPlus: 'whatsappPlus',
  instagramEnhancer: 'instagramEnhancer',
  redirectTrace: 'redirectTrace',
  totpAccounts: 'totpAccounts',
  saveImageAs: 'saveImageAs',
  imageDownloader: 'imageDownloader',
  imageLinks: 'imageLinks',
  pip: 'pip',
  linkPreview: 'linkPreview',
  linkPreviewHistory: 'linkPreviewHistory',
  keyboardShortcuts: 'keyboardShortcuts',
  netMonitor: 'netMonitor',
  netMonitorLog: 'netMonitorLog',
  netMonitorHeartbeat: 'netMonitorHeartbeat',
  speedTestHistory: 'speedTestHistory',
  interceptorRules: 'interceptorRules',
  interceptorGroups: 'interceptorGroups',
  interceptorLibrary: 'interceptorLibrary',
  interceptorSettings: 'interceptorSettings',
  interceptorApiCollections: 'interceptorApiCollections',
  interceptorApiHistory: 'interceptorApiHistory',
  reactDevtools: 'reactDevtools',
  /** Resolved light/dark state of the UI; the service worker can't evaluate `prefers-color-scheme` itself. */
  uiDark: 'uiDark',
  meta: 'meta',
  scriptStudio: 'scriptStudio',
  scriptStudioSettings: 'scriptStudioSettings',
  cssGeneratorLibrary: 'cssGeneratorLibrary',
  pageInspector: 'pageInspector',
  selectorStudio: 'selectorStudio',
  bugReporterDraft: 'bugReporterDraft',
  bugReporterHistory: 'bugReporterHistory',
  bugReporterPrefs: 'bugReporterPrefs',
  downloadManager: 'downloadManager',
  historyManager: 'historyManager',
  bookmarkWorkspace: 'toolbox.bookmarks.workspace.v1',
  securityCenterSettings: 'securityCenterSettings',
  securityCenterEvents: 'securityCenterEvents',
  securityCenterProviders: 'securityCenterProviders',
  securityCenterDnsHistory: 'securityCenterDnsHistory',
  dataScraperTemplates: 'dataScraperTemplates',
  dataScraperHistory: 'dataScraperHistory',
  dataScraperPrefs: 'dataScraperPrefs',
} as const

import { getExtensionName } from '@/core/i18n/chromeMessages'

export const APP_NAME = getExtensionName()

export const MAX_RECENT_TOOLS = 8
export const DEFAULT_CLIPBOARD_HISTORY_LIMIT = 100
export const MAX_CLIPBOARD_HISTORY_LIMIT = 1000
