import { describe, expect, it } from 'vitest'
import type { Moment } from './moments'
import { bucketsFor, sizeAxes, type SizeAxisOptions } from './sizeAxes'
import { linearBuckets, logBuckets, tallestBucket } from './sizeDistribution'
import type { ListedSizes } from './steadyAxis'

const MINUTE = 60_000
// Quiet, then a storm with many small incidents and a few large ones.
const sizes = Array.from({ length: 40 }, (_, i) => (i < 20 || i > 30 ? [1, 3] : [...Array<number>(80).fill(2), 40 * i, 7, 7]))
const moments: Moment[] = sizes.map((_, i) => ({ commitId: i, chartMs: i * 15 * MINUTE, fetchedAt: new Date(0) }))
const listed: ListedSizes[] = sizes.map((each) => ({ sizes: each, customers: each.reduce((a, b) => a + b), largest: Math.max(...each) }))
const played = { start: 0, end: 600 * MINUTE, easeMs: 40 * MINUTE }

describe('sizeAxes', () => {
  const metrics = ['incidents', 'customers'] as const
  it.each(metrics.flatMap((metric) => (['linear', 'log'] as const).map((xScale) => ({ metric, xScale }))))(
    'always has room for every bar: $xScale, $metric',
    ({ metric, xScale }) => {
      const options: SizeAxisOptions = { metric, xScale, aggregation: 'bucketed' }
      const { x, y, bucketWidth, lastSize } = sizeAxes(listed, moments, played, options)
      moments.forEach(({ chartMs }, i) => {
        const width = bucketWidth(chartMs)
        const buckets = xScale === 'log' ? logBuckets([], lastSize) : linearBuckets([], lastSize, width)
        const shown = xScale === 'log' ? x(chartMs) : x(chartMs) / width
        expect(shown).toBeGreaterThanOrEqual(bucketsFor(buckets, listed[i].largest))
        // Still readable.
        expect(shown).toBeLessThan(75)
        expect(shown).toBeLessThan(buckets.length)
        expect(y(chartMs)).toBeGreaterThanOrEqual(tallestBucket(buckets, listed[i].sizes, metric))
      })
    },
  )

  it('covers the totals for a cumulative chart', () => {
    const { x, y } = sizeAxes(listed, moments, played, { metric: 'customers', xScale: 'log', aggregation: 'cumulative' })
    moments.forEach(({ chartMs }, i) => {
      expect(x(chartMs)).toBeGreaterThanOrEqual(listed[i].largest)
      expect(y(chartMs)).toBeGreaterThanOrEqual(listed[i].customers)
    })
  })
})
