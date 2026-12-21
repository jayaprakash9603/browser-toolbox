export const PANEL_TABS = ['thisPage', 'library', 'editor', 'settings', 'backup'] as const
export const FULL_TAB_TABS = ['library', 'editor', 'settings', 'backup', 'api'] as const
export const ALL_TABS = ['thisPage', 'library', 'editor', 'settings', 'backup', 'api'] as const
export type StudioTab = (typeof ALL_TABS)[number]
