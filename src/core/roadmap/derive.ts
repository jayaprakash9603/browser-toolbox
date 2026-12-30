import { dayNumber, spanDays } from './dates'
import type { RoadmapDocument, RoadmapItem, RoadmapStatus } from './types'

export interface ItemRange {
  item: RoadmapItem
  startDay: number
  endDay: number
}

/** Items with their parsed day range. Validation guarantees both dates are valid. */
export function itemRanges(items: readonly RoadmapItem[]): ItemRange[] {
  return items.map((item) => ({
    item,
    startDay: dayNumber(item.start) ?? 0,
    endDay: dayNumber(item.end) ?? 0,
  }))
}

/**
 * Progress rolled up by duration: a 30-day task counts more than a 3-day task. Items with no
 * time in the window are ignored, so the result is 0 when nothing is scheduled.
 */
export function weightedProgress(items: readonly RoadmapItem[]): number {
  let weight = 0
  let done = 0
  for (const { item, startDay, endDay } of itemRanges(items)) {
    const days = spanDays(startDay, endDay)
    weight += days
    done += days * item.progress
  }
  return weight === 0 ? 0 : Math.round(done / weight)
}

export function countByStatus(items: readonly RoadmapItem[]): Record<RoadmapStatus, number> {
  const counts: Record<RoadmapStatus, number> = {
    'not-started': 0,
    'in-progress': 0,
    done: 0,
    blocked: 0,
  }
  for (const item of items) counts[item.status] += 1
  return counts
}

/** Items that are active on any day of `[fromDay, toDay]`. */
export function itemsInWindow(
  items: readonly RoadmapItem[],
  fromDay: number,
  toDay: number,
): RoadmapItem[] {
  return itemRanges(items)
    .filter((range) => range.startDay <= toDay && range.endDay >= fromDay)
    .map((range) => range.item)
}

/** Earliest and latest day across the document, used to size every view consistently. */
export function documentRange(doc: RoadmapDocument): { startDay: number; endDay: number } {
  return {
    startDay: dayNumber(doc.start) ?? 0,
    endDay: dayNumber(doc.end) ?? 0,
  }
}

/** Today's local calendar day as a day number, for the today marker. */
export function todayDay(): number {
  const now = new Date()
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
}
