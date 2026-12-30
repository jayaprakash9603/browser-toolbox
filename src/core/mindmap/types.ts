/** Canonical in-memory model for a mind map (schema version 1). */
export const FORMAT_ID = 'browser-toolbox-mindmap' as const
export const SCHEMA_VERSION = 1 as const

export const LAYOUTS = ['side', 'right', 'left', 'down'] as const
export type MindMapLayout = (typeof LAYOUTS)[number]

export const THEME_IDS = ['light', 'dark'] as const
export type MindMapThemeId = (typeof THEME_IDS)[number]

export const TASK_STATUSES = ['todo', 'doing', 'done', 'blocked'] as const
export type MindMapTaskStatus = (typeof TASK_STATUSES)[number]

export const ARROW_MODES = ['end', 'both'] as const
export type MindMapArrowMode = (typeof ARROW_MODES)[number]

export const DASH_STYLES = ['solid', 'dashed', 'dotted'] as const
export type MindMapDashStyle = (typeof DASH_STYLES)[number]

export interface MindMapTask {
  status: MindMapTaskStatus
  progress?: number
  priority?: 1 | 2 | 3
  due?: string
}

export interface MindMapStyle {
  fill?: string
  color?: string
  fontWeight?: 400 | 700
  fontSize?: number
}

export type MindMapLink = { url: string } | { topic: string }

export interface MindMapImage {
  /** `data:image/(png|jpeg|webp|gif);base64,...` or `asset:<sha256>`. */
  src: string
  width?: number
  height?: number
}

export interface MindMapTopic {
  id: string
  text: string
  children: MindMapTopic[]
  notes?: string
  task?: MindMapTask
  icons?: string[]
  tags?: string[]
  link?: MindMapLink
  image?: MindMapImage
  style?: MindMapStyle
  collapsed?: boolean
  extensions?: Record<string, unknown>
}

export interface MindMapRelation {
  id: string
  from: string
  to: string
  label?: string
  arrows: MindMapArrowMode
  dash: MindMapDashStyle
  extensions?: Record<string, unknown>
}

export interface MindMapDocument {
  format: typeof FORMAT_ID
  schemaVersion: typeof SCHEMA_VERSION
  title: string
  layout: MindMapLayout
  theme: MindMapThemeId
  root: MindMapTopic
  relations: MindMapRelation[]
  extensions: Record<string, unknown>
}
