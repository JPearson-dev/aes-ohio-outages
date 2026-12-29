import { describe, expect, it } from 'vitest'
import { findDataGaps, gapBetween, missedUpdates } from './dataGaps'

const minutes = (...values: number[]) => values.map((value) => value * 60_000)

describe('findDataGaps', () => {
  it('finds nothing in regular updates, allowing for some drift', () => {
    expect(findDataGaps(minutes(0, 15, 31, 45, 60))).toEqual([])
    expect(findDataGaps([])).toEqual([])
  })

  it('finds missing updates, even just one', () => {
    const gaps = findDataGaps(minutes(0, 15, 45, 60, 300))
    expect(gaps.map(missedUpdates)).toEqual([1, 15])
    expect(gaps[0]).toEqual({ start: 22.5 * 60_000, end: 37.5 * 60_000 })
  })
})

describe('gapBetween', () => {
  const gaps = findDataGaps(minutes(0, 15, 60, 75))

  it('finds a gap between two moments', () => {
    expect(gapBetween(gaps, ...(minutes(15, 60) as [number, number]))).toBe(gaps[0])
  })

  it('ignores gaps that only touch the ends', () => {
    expect(gapBetween(gaps, ...(minutes(0, 15) as [number, number]))).toBeNull()
    expect(gapBetween(gaps, ...(minutes(60, 75) as [number, number]))).toBeNull()
  })
})
