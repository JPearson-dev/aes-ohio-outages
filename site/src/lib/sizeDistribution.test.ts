import { describe, expect, it } from 'vitest'
import { cumulativePoints, linearBuckets, logBuckets, tallestBucket, type SizeDistributionBucket } from './sizeDistribution'

const edges = (buckets: SizeDistributionBucket[]) => buckets.map(({ start, end }) => [start, end])

// True of both kinds of bucket.
describe.each([
  ['linearBuckets', linearBuckets],
  ['logBuckets', logBuckets],
])('%s', (_name, makeBuckets) => {
  it.each([10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000])('covers 1 to %i without gaps, in a readable number', (end) => {
    const buckets = makeBuckets([], end)
    expect(buckets[0].start).toBe(1)
    expect(buckets.at(-1)!.end).toBeGreaterThanOrEqual(end)
    expect(buckets.length).toBeLessThanOrEqual(60)
    for (let i = 1; i < buckets.length; i++) expect(buckets[i].start).toBe(buckets[i - 1].end + 1)
  })

  it('has one for each size up to 10', () => {
    expect(edges(makeBuckets([], 10)).slice(0, 9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((size) => [size, size]))
  })

  it('puts every value in the bucket that covers it', () => {
    const values = [1, 1, 2, 5, 9, 20, 20, 64, 65, 300, 2500]
    const buckets = makeBuckets(values, 5000)
    for (const { start, end, count, customersTotal } of buckets) {
      const inside = values.filter((value) => value >= start && value <= end)
      expect(count).toBe(inside.length)
      expect(customersTotal).toBe(inside.reduce((a, b) => a + b, 0))
    }
    expect(buckets.reduce((sum, { count }) => sum + count, 0)).toBe(values.length)
  })
})

describe('linearBuckets', () => {
  it('has round widths that go evenly into the axis', () => {
    expect(edges(linearBuckets([], 200)).slice(0, 2)).toEqual([[1, 5], [6, 10]])
    for (const end of [10, 50, 100, 200, 500, 1000, 2000, 5000]) expect(linearBuckets([], end).at(-1)!.end).toBe(end)
  })
})

describe('logBuckets', () => {
  it('keeps the same edges when the axis grows', () => {
    const small = edges(logBuckets([], 200))
    expect(edges(logBuckets([], 5000)).slice(0, small.length)).toEqual(small)
  })

  it('never gets narrower', () => {
    const widths = logBuckets([], 5000).map(({ start, end }) => end - start + 1)
    expect(widths.slice(0, 9)).toEqual(Array(9).fill(1))
    expect(widths.at(-1)).toBeGreaterThan(100)
  })
})

describe('tallestBucket', () => {
  it('matches the buckets filled with those values', () => {
    const values = [1, 1, 1, 30, 32]
    const empty = linearBuckets([], 200)
    expect(tallestBucket(empty, values, 'incidents')).toBe(3)
    expect(tallestBucket(empty, values, 'customers')).toBe(32)
    expect(tallestBucket(empty, [], 'customers')).toBe(0)
  })
})

describe('cumulativePoints', () => {
  it('returns nothing for no values', () => {
    expect(cumulativePoints([])).toEqual([])
  })

  it('gives one point per distinct value, accumulating counts and totals in order', () => {
    expect(cumulativePoints([5, 1, 3, 1])).toEqual([
      { value: 1, count: 2, customersTotal: 2 },
      { value: 3, count: 3, customersTotal: 5 },
      { value: 5, count: 4, customersTotal: 10 },
    ])
  })

  it('does not reorder its input', () => {
    const values = [3, 1, 2]
    cumulativePoints(values)
    expect(values).toEqual([3, 1, 2])
  })
})
