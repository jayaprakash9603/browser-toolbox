import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dayNumber, fractionOf, isoFromDay, monthSpans, spanDays } from '@/core/roadmap/dates'
import { parseRoadmapText } from '@/core/roadmap/parse'
import { ROADMAP_VIEWS } from '@/core/roadmap/types'

const SAMPLES_DIR = join(process.cwd(), 'docs', 'roadmap', 'samples')

describe('roadmap dates', () => {
  it('round-trips ISO dates through day numbers', () => {
    const day = dayNumber('2027-03-31')
    expect(day).not.toBeNull()
    expect(isoFromDay(day as number)).toBe('2027-03-31')
  })

  it('rejects impossible dates', () => {
    expect(dayNumber('2027-02-30')).toBeNull()
    expect(dayNumber('2027-13-01')).toBeNull()
    expect(dayNumber('not-a-date')).toBeNull()
  })

  it('counts inclusive span days', () => {
    expect(spanDays(dayNumber('2027-01-01') as number, dayNumber('2027-01-01') as number)).toBe(1)
    expect(spanDays(dayNumber('2027-01-01') as number, dayNumber('2027-01-31') as number)).toBe(31)
  })

  it('clamps fractions into 0..1', () => {
    const start = dayNumber('2027-01-01') as number
    const end = dayNumber('2027-01-11') as number
    expect(fractionOf(start, start, end)).toBe(0)
    // Position of the day's start: the last of 11 days begins at 10/11.
    expect(fractionOf(end, start, end)).toBeCloseTo(10 / 11)
    expect(fractionOf(end + 1, start, end)).toBe(1)
    expect(fractionOf(start - 5, start, end)).toBe(0)
    expect(fractionOf(end + 5, start, end)).toBe(1)
  })

  it('splits a range into clipped month spans', () => {
    const spans = monthSpans(dayNumber('2027-01-20') as number, dayNumber('2027-02-05') as number)
    expect(spans.map((span) => span.key)).toEqual(['2027-01', '2027-02'])
    expect(spans[0].startDay).toBe(dayNumber('2027-01-20'))
    expect(spans[1].endDay).toBe(dayNumber('2027-02-05'))
  })
})

describe('roadmap samples', () => {
  const files = readdirSync(SAMPLES_DIR).filter((name) => name.endsWith('.json'))

  it('ships one sample for every view type', () => {
    const views = files.map((name) => {
      const result = parseRoadmapText(readFileSync(join(SAMPLES_DIR, name), 'utf8'))
      return result.ok ? result.document.view : null
    })
    expect(views.sort()).toEqual([...ROADMAP_VIEWS].sort())
  })

  for (const name of files) {
    it(`${name} is a valid roadmap`, () => {
      const result = parseRoadmapText(readFileSync(join(SAMPLES_DIR, name), 'utf8'))
      if (!result.ok) {
        throw new Error(JSON.stringify(result.errors, null, 2))
      }
      expect(result.document.items.length).toBeGreaterThan(0)
    })
  }
})
