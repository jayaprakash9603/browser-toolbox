/** Roadmap document model. Dates are calendar days (`YYYY-MM-DD`), never times. */

export const ROADMAP_FORMAT = 'browser-toolbox-roadmap'
export const ROADMAP_SCHEMA_VERSION = 1

export const ROADMAP_VIEWS = ['timeline', 'gantt', 'calendar', 'mindmap'] as const
export type RoadmapView = (typeof ROADMAP_VIEWS)[number]

export const ROADMAP_STATUSES = ['not-started', 'in-progress', 'done', 'blocked'] as const
export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number]

export const ROADMAP_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const
export type RoadmapPriority = (typeof ROADMAP_PRIORITIES)[number]

/** Lane colours are names from a fixed palette; the view maps them to styles. */
export const ROADMAP_LANE_COLORS = ['indigo', 'violet', 'cyan', 'emerald', 'amber', 'rose'] as const
export type RoadmapLaneColor = (typeof ROADMAP_LANE_COLORS)[number]

export interface RoadmapLane {
  id: string
  title: string
  color: RoadmapLaneColor
}

export interface RoadmapItem {
  id: string
  lane: string
  title: string
  start: string
  end: string
  /** Whole percent, 0 to 100. */
  progress: number
  status: RoadmapStatus
  priority?: RoadmapPriority
  notes?: string
}

export interface RoadmapMilestone {
  id: string
  title: string
  date: string
  lane?: string
}

/** `from` must finish before `to` starts (finish-to-start). */
export interface RoadmapDependency {
  from: string
  to: string
}

export interface RoadmapDocument {
  format: typeof ROADMAP_FORMAT
  schemaVersion: typeof ROADMAP_SCHEMA_VERSION
  id: string
  title: string
  description?: string
  /** The view that opens first for this roadmap. */
  view: RoadmapView
  start: string
  end: string
  lanes: RoadmapLane[]
  items: RoadmapItem[]
  milestones: RoadmapMilestone[]
  dependencies: RoadmapDependency[]
}
