import { dayNumber } from './dates'
import {
  ROADMAP_FORMAT,
  ROADMAP_LANE_COLORS,
  ROADMAP_PRIORITIES,
  ROADMAP_SCHEMA_VERSION,
  ROADMAP_STATUSES,
  ROADMAP_VIEWS,
  type RoadmapDocument,
} from './types'

export interface RoadmapError {
  /** Dotted path to the offending field, for example `items[2].end`. */
  path: string
  message: string
}

export type RoadmapParseResult =
  { ok: true; document: RoadmapDocument } | { ok: false; errors: RoadmapError[] }

type Record_ = Record<string, unknown>

const isRecord = (value: unknown): value is Record_ =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Parses and validates roadmap JSON text. Never throws on bad input. */
export function parseRoadmapText(text: string): RoadmapParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: [{ path: '', message: 'The file is not valid JSON.' }] }
  }
  return validateRoadmap(raw)
}

/** Checks the whole document and returns every problem found, not just the first. */
export function validateRoadmap(raw: unknown): RoadmapParseResult {
  const errors: RoadmapError[] = []
  const fail = (path: string, message: string) => errors.push({ path, message })

  if (!isRecord(raw)) {
    return { ok: false, errors: [{ path: '', message: 'The roadmap must be a JSON object.' }] }
  }
  if (raw.format !== ROADMAP_FORMAT) fail('format', `Expected format "${ROADMAP_FORMAT}".`)
  if (raw.schemaVersion !== ROADMAP_SCHEMA_VERSION) {
    fail('schemaVersion', `Expected schemaVersion ${ROADMAP_SCHEMA_VERSION}.`)
  }
  const id = requiredString(raw, 'id', '', fail)
  const title = requiredString(raw, 'title', '', fail)
  if (raw.description !== undefined && typeof raw.description !== 'string') {
    fail('description', 'Must be a string.')
  }
  if (!ROADMAP_VIEWS.includes(raw.view as never)) {
    fail('view', `Must be one of: ${ROADMAP_VIEWS.join(', ')}.`)
  }
  const start = dateField(raw, 'start', '', fail)
  const end = dateField(raw, 'end', '', fail)
  if (start !== null && end !== null && start > end) fail('end', 'Must not be before start.')

  const laneIds = new Set<string>()
  const lanes = arrayField(raw, 'lanes', fail)
  lanes.forEach((lane, index) => {
    const path = `lanes[${index}]`
    if (!isRecord(lane)) return fail(path, 'Must be an object.')
    const laneId = requiredString(lane, 'id', path, fail)
    requiredString(lane, 'title', path, fail)
    if (!ROADMAP_LANE_COLORS.includes(lane.color as never)) {
      fail(`${path}.color`, `Must be one of: ${ROADMAP_LANE_COLORS.join(', ')}.`)
    }
    if (laneId !== null) {
      if (laneIds.has(laneId)) fail(`${path}.id`, `Duplicate id "${laneId}".`)
      laneIds.add(laneId)
    }
  })

  // Items and milestones share one id space, because dependencies refer to either.
  const ids = new Set<string>()
  const claim = (value: string | null, path: string) => {
    if (value === null) return
    if (ids.has(value)) fail(`${path}.id`, `Duplicate id "${value}".`)
    ids.add(value)
  }
  const itemIds = new Set<string>()
  const items = arrayField(raw, 'items', fail)
  items.forEach((item, index) => {
    const path = `items[${index}]`
    if (!isRecord(item)) return fail(path, 'Must be an object.')
    const itemId = requiredString(item, 'id', path, fail)
    claim(itemId, path)
    if (itemId !== null) itemIds.add(itemId)
    requiredString(item, 'title', path, fail)
    const lane = requiredString(item, 'lane', path, fail)
    if (lane !== null && !laneIds.has(lane)) fail(`${path}.lane`, `Unknown lane "${lane}".`)
    const itemStart = dateField(item, 'start', path, fail)
    const itemEnd = dateField(item, 'end', path, fail)
    if (itemStart !== null && itemEnd !== null && itemStart > itemEnd) {
      fail(`${path}.end`, 'Must not be before start.')
    }
    if (
      !Number.isInteger(item.progress) ||
      (item.progress as number) < 0 ||
      (item.progress as number) > 100
    ) {
      fail(`${path}.progress`, 'Must be a whole number from 0 to 100.')
    }
    if (!ROADMAP_STATUSES.includes(item.status as never)) {
      fail(`${path}.status`, `Must be one of: ${ROADMAP_STATUSES.join(', ')}.`)
    }
    if (item.priority !== undefined && !ROADMAP_PRIORITIES.includes(item.priority as never)) {
      fail(`${path}.priority`, `Must be one of: ${ROADMAP_PRIORITIES.join(', ')}.`)
    }
  })

  const milestones = arrayField(raw, 'milestones', fail)
  milestones.forEach((milestone, index) => {
    const path = `milestones[${index}]`
    if (!isRecord(milestone)) return fail(path, 'Must be an object.')
    claim(requiredString(milestone, 'id', path, fail), path)
    requiredString(milestone, 'title', path, fail)
    dateField(milestone, 'date', path, fail)
    if (milestone.lane !== undefined) {
      if (typeof milestone.lane !== 'string' || !laneIds.has(milestone.lane)) {
        fail(`${path}.lane`, 'Must name an existing lane.')
      }
    }
  })

  const dependencies = arrayField(raw, 'dependencies', fail)
  const edges: Array<[string, string]> = []
  dependencies.forEach((dependency, index) => {
    const path = `dependencies[${index}]`
    if (!isRecord(dependency)) return fail(path, 'Must be an object.')
    const from = requiredString(dependency, 'from', path, fail)
    const to = requiredString(dependency, 'to', path, fail)
    if (from !== null && !itemIds.has(from)) fail(`${path}.from`, `Unknown item "${from}".`)
    if (to !== null && !itemIds.has(to)) fail(`${path}.to`, `Unknown item "${to}".`)
    if (from !== null && from === to) fail(path, 'A task cannot depend on itself.')
    if (from !== null && to !== null) edges.push([from, to])
  })

  if (errors.length === 0 && hasCycle(edges)) {
    fail('dependencies', 'The dependencies form a cycle, so no schedule can satisfy them.')
  }

  if (errors.length > 0 || id === null || title === null || start === null || end === null) {
    return { ok: false, errors }
  }
  return {
    ok: true,
    document: raw as unknown as RoadmapDocument,
  }
}

function requiredString(
  source: Record_,
  key: string,
  parent: string,
  fail: (path: string, message: string) => void,
): string | null {
  const path = parent ? `${parent}.${key}` : key
  const value = source[key]
  if (typeof value !== 'string' || value.trim() === '') {
    fail(path, 'Must be a non-empty string.')
    return null
  }
  return value
}

/** Returns the day number for a valid date field, otherwise reports it and returns null. */
function dateField(
  source: Record_,
  key: string,
  parent: string,
  fail: (path: string, message: string) => void,
): number | null {
  const path = parent ? `${parent}.${key}` : key
  const value = source[key]
  const day = typeof value === 'string' ? dayNumber(value) : null
  if (day === null) fail(path, 'Must be a real calendar date in YYYY-MM-DD form.')
  return day
}

function arrayField(
  source: Record_,
  key: string,
  fail: (path: string, message: string) => void,
): unknown[] {
  const value = source[key]
  if (!Array.isArray(value)) {
    fail(key, 'Must be an array.')
    return []
  }
  return value
}

/** Depth-first cycle check over the dependency graph. */
function hasCycle(edges: ReadonlyArray<readonly [string, string]>): boolean {
  const next = new Map<string, string[]>()
  for (const [from, to] of edges) {
    const list = next.get(from) ?? []
    list.push(to)
    next.set(from, list)
  }
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (node: string): boolean => {
    const mark = state.get(node)
    if (mark === 'visiting') return true
    if (mark === 'done') return false
    state.set(node, 'visiting')
    for (const child of next.get(node) ?? []) {
      if (visit(child)) return true
    }
    state.set(node, 'done')
    return false
  }
  for (const node of next.keys()) {
    if (visit(node)) return true
  }
  return false
}
