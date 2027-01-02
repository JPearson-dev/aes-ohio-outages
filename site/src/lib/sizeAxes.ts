// The size chart's axes while time plays. How tall its bars are depends on its
// buckets, which depend on the x axis, so they're worked out in that order.
import { MIN_SIZE_MAX, MIN_Y_MAX } from '../config'
import type { Moment } from './moments'
import { linearBuckets, linearBucketWidth, logBuckets, tallestBucket, type SizeDistributionBucket } from './sizeDistribution'
import { smoothCeiling, type Curve, type ListedSizes } from './steadyAxis'
import type { TimeRange } from './timeRange'

// Room above the tallest bar or line.
export const HEADROOM = 1.05

export interface SizeAxisOptions {
  metric: 'incidents' | 'customers'
  aggregation: 'bucketed' | 'cumulative'
  xScale: 'linear' | 'log'
}

export interface SizeAxes {
  // Where the x axis ends: a number of customers, or of log buckets for a bar
  // chart with those.
  x: Curve
  y: Curve
  // For linear bars.
  bucketWidth: Curve
  // More than are ever shown, so that there's always one where the axis ends.
  lastSize: number
}

// How many buckets it takes to show a size.
export function bucketsFor(buckets: SizeDistributionBucket[], size: number): number {
  return buckets.findLastIndex(({ start }) => start <= size) + 1
}

export function sizeAxes(
  listed: ListedSizes[],
  moments: Moment[],
  played: TimeRange & { easeMs: number },
  { metric, aggregation, xScale }: SizeAxisOptions,
): SizeAxes {
  const over = (valueAt: (index: number) => number, least: number) => smoothCeiling(moments, played, valueAt, least)
  const largest = over((index) => listed[index].largest, MIN_SIZE_MAX)
  const bucketWidth: Curve = (ms) => linearBucketWidth(largest(ms))
  const lastSize = 2 * listed.reduce((most, each) => Math.max(most, each.largest), MIN_SIZE_MAX)
  const height = (valueAt: (index: number) => number) => over((index) => valueAt(index) * HEADROOM, MIN_Y_MAX)

  if (aggregation === 'cumulative') {
    const y = height((index) => (metric === 'incidents' ? listed[index].sizes.length : listed[index].customers))
    return { x: largest, y, bucketWidth, lastSize }
  }
  if (xScale === 'log') {
    const buckets = logBuckets([], lastSize)
    const x = over((index) => bucketsFor(buckets, listed[index].largest), bucketsFor(buckets, MIN_SIZE_MAX))
    return { x, y: height((index) => tallestBucket(buckets, listed[index].sizes, metric)), bucketWidth, lastSize }
  }
  const widthAt = (index: number) => bucketWidth(moments[index].chartMs)
  // To the end of the last bucket, so that its bar isn't cut off.
  const x = over((index) => Math.ceil(listed[index].largest / widthAt(index)) * widthAt(index), MIN_SIZE_MAX)
  const y = height((index) => {
    const { sizes, largest: most } = listed[index]
    return tallestBucket(linearBuckets([], Math.max(most, MIN_SIZE_MAX), widthAt(index)), sizes, metric)
  })
  return { x, y, bucketWidth, lastSize }
}
