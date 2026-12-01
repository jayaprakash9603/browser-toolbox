/** Deep-link tab ids (`?tab=`) stay stable; the UI groups them into five primary tabs. */

export const JA_TABS = [
  'pipeline',
  'list',
  'review',
  'discovery',
  'dashboard',
  'assistant',
  'profile',
  'settings',
] as const

export type JaTabId = (typeof JA_TABS)[number]

export const JA_PRIMARY_TABS = [
  'applications',
  'discovery',
  'dashboard',
  'assistant',
  'profile',
] as const

export type JaPrimaryTab = (typeof JA_PRIMARY_TABS)[number]

export const JA_APP_TABS = ['pipeline', 'list', 'review'] as const
export type JaAppTab = (typeof JA_APP_TABS)[number]

export const JA_PROFILE_TABS = ['profile', 'settings'] as const
export type JaProfileTab = (typeof JA_PROFILE_TABS)[number]

export function isJaAppTab(tab: JaTabId): tab is JaAppTab {
  return (JA_APP_TABS as readonly string[]).includes(tab)
}

export function isJaProfileTab(tab: JaTabId): tab is JaProfileTab {
  return (JA_PROFILE_TABS as readonly string[]).includes(tab)
}

export function primaryFromTab(tab: JaTabId): JaPrimaryTab {
  if (isJaAppTab(tab)) return 'applications'
  if (isJaProfileTab(tab)) return 'profile'
  return tab
}

/** Pick a deep-link tab when the user switches a primary underline tab. */
export function tabForPrimary(primary: JaPrimaryTab, current: JaTabId): JaTabId {
  if (primary === 'applications') return isJaAppTab(current) ? current : 'pipeline'
  if (primary === 'profile') return isJaProfileTab(current) ? current : 'profile'
  return primary
}
