const MS_PER_DAY = 86_400_000
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Day number since 1970-01-01 (UTC) for a valid `YYYY-MM-DD` string, otherwise null. */
export function dayNumber(iso: string): number | null {
  const match = ISO_DAY.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = Date.UTC(year, month - 1, day)
  const date = new Date(ms)
  // Rejects impossible dates such as 2027-02-31, which Date.UTC would roll over.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return Math.round(ms / MS_PER_DAY)
}

export function isoFromDay(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10)
}

export interface MonthSpan {
  /** `YYYY-MM` key. */
  key: string
  year: number
  /** 0-based month index. */
  month: number
  /** First and last day of the month, clipped to the roadmap range. */
  startDay: number
  endDay: number
}

/** The calendar months a roadmap range touches, clipped to the range. */
export function monthSpans(startDay: number, endDay: number): MonthSpan[] {
  const spans: MonthSpan[] = []
  const startDate = new Date(startDay * MS_PER_DAY)
  let year = startDate.getUTCFullYear()
  let month = startDate.getUTCMonth()
  for (;;) {
    const first = Math.round(Date.UTC(year, month, 1) / MS_PER_DAY)
    const last = Math.round(Date.UTC(year, month + 1, 0) / MS_PER_DAY)
    if (first > endDay) break
    spans.push({
      key: `${year}-${String(month + 1).padStart(2, '0')}`,
      year,
      month,
      startDay: Math.max(first, startDay),
      endDay: Math.min(last, endDay),
    })
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }
  return spans
}

/** Position of a day inside a range as a fraction from 0 to 1 (clamped). */
export function fractionOf(day: number, startDay: number, endDay: number): number {
  const total = Math.max(1, endDay - startDay + 1)
  return Math.min(1, Math.max(0, (day - startDay) / total))
}

/** Span length in days, both ends inclusive. */
export function spanDays(startDay: number, endDay: number): number {
  return endDay - startDay + 1
}
