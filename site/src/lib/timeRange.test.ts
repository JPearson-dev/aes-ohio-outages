import { describe, expect, it } from 'vitest'
import { DEFAULT_SPAN_MS, clampRange, peaksInRange, rangeShowing, spanOf, timeTicks } from './timeRange'

const DAY = 24 * 60 * 60_000
const extent = { start: 0, end: 100 * DAY }

describe('clampRange', () => {
  it('slides a range back into the data without shortening it', () => {
    expect(clampRange({ start: -3 * DAY, end: 4 * DAY }, extent)).toEqual({ start: 0, end: 7 * DAY })
    expect(clampRange({ start: 98 * DAY, end: 105 * DAY }, extent)).toEqual({ start: 93 * DAY, end: 100 * DAY })
  })

  it('stops at everything we have', () => {
    expect(clampRange({ start: -DAY, end: 400 * DAY }, extent)).toEqual(extent)
  })
})

describe('rangeShowing', () => {
  it('starts with a week either side', () => {
    expect(rangeShowing(null, 50 * DAY, extent)).toEqual({ start: 43 * DAY, end: 57 * DAY })
    expect(spanOf(rangeShowing(null, 100 * DAY, extent))).toBe(DEFAULT_SPAN_MS)
  })

  it('stays put while the selected time is in it', () => {
    const range = { start: 10 * DAY, end: 13 * DAY }
    expect(rangeShowing(range, 10 * DAY, extent)).toEqual(range)
    expect(rangeShowing(range, 13 * DAY, extent)).toEqual(range)
  })

  it('follows the selected time out of it, keeping its length', () => {
    expect(rangeShowing({ start: 10 * DAY, end: 12 * DAY }, 50 * DAY, extent)).toEqual({ start: 49 * DAY, end: 51 * DAY })
  })
})

describe('peaksInRange', () => {
  const points = [1, 5, 2, 9, 3, 4, 7].map((value, ms) => ({ ms, value }))

  it('keeps the highest point of each step, plus one past each end', () => {
    expect(peaksInRange(points, { start: 1, end: 5 }, 2).map((p) => p.ms)).toEqual([0, 1, 3, 5, 6])
  })

  it('is empty without data', () => {
    expect(peaksInRange([], { start: 1, end: 5 }, 2)).toEqual([])
  })
})

describe('timeTicks', () => {
  const at = (day: number, hour = 0) => new Date(2026, 8, day, hour).getTime()

  it('uses hours for a short range and midnights for a longer one', () => {
    expect(timeTicks({ start: at(6, 5), end: at(7, 5) }, 5)).toEqual([at(6, 6), at(6, 12), at(6, 18), at(7)])
    expect(timeTicks({ start: at(6, 5), end: at(20, 5) }, 7)).toEqual([7, 9, 11, 13, 15, 17, 19].map((d) => at(d)))
  })
})
