import type { Database } from 'sql.js'
import { queryIncidentsAt } from './incidents'
import { roundStep } from './steadyAxis'

export interface SizeDistributionBucket {
  start: number
  end: number
  count: number
  customersTotal: number
}

// Each incident's customers_affected value as it stood at a given commit,
// among incidents active then - see queryIncidentsAt for what "active" and
// "as it stood" mean.
export function queryCustomersAffectedAt(db: Database, commitId: number): number[] {
  return queryIncidentsAt(db, commitId).map((incident) => incident.customersAffected)
}

// Most of these fit across the chart.
const MAX_BUCKETS = 50

// A round number, so that it changes as rarely as it can.
export function linearBucketWidth(end: number): number {
  return roundStep(Math.ceil(end / MAX_BUCKETS))
}

// Equal-width buckets for sizes from 1 to an end that's at least the largest.
export function linearBuckets(values: number[], end: number, width = linearBucketWidth(end)): SizeDistributionBucket[] {
  const buckets: SizeDistributionBucket[] = []
  for (let start = 1; start <= end; start += width) {
    buckets.push({ start, end: start + width - 1, count: 0, customersTotal: 0 })
  }
  return fill(buckets, values)
}

// Makes about 60 buckets for the largest incident so far, of 5,038 customers.
const BUCKETS_PER_DECADE = 16

// Buckets that grow with the size - narrow at the small end, where most
// incidents are - so a log-scale x axis still shows equal-width bars. Their
// edges are always the same, and a larger end only adds more.
//
// Near the small end several edges round up to the same integer. Those are
// dropped, which leaves a bucket for each size up to 10.
export function logBuckets(values: number[], end: number): SizeDistributionBucket[] {
  const buckets: SizeDistributionBucket[] = []
  // The epsilon keeps floating-point error (an edge meant to be exactly 10
  // computing as 10.000000000002) from pushing ceil up a whole integer.
  const edge = (i: number) => Math.ceil(10 ** (i / BUCKETS_PER_DECADE) - 1e-9)
  for (let i = 0; edge(i) <= end; i++) {
    if (edge(i + 1) > edge(i)) buckets.push({ start: edge(i), end: edge(i + 1) - 1, count: 0, customersTotal: 0 })
  }
  return fill(buckets, values)
}

function fill(buckets: SizeDistributionBucket[], values: number[]): SizeDistributionBucket[] {
  for (const value of values) {
    const bucket = buckets[findBucketIndex(buckets, value)]
    bucket.count++
    bucket.customersTotal += value
  }
  return buckets
}

// The height of the tallest bar if these buckets held these values instead.
export function tallestBucket(buckets: SizeDistributionBucket[], values: number[], metric: 'incidents' | 'customers'): number {
  const heights = new Array<number>(buckets.length).fill(0)
  for (const value of values) heights[findBucketIndex(buckets, value)] += metric === 'incidents' ? 1 : value
  return Math.max(...heights)
}

// Binary search for the last bucket starting at or below value. Buckets are
// contiguous and sorted, so that's the one containing it.
function findBucketIndex(buckets: SizeDistributionBucket[], value: number): number {
  let lo = 0
  let hi = buckets.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (buckets[mid].start <= value) lo = mid
    else hi = mid - 1
  }
  return lo
}

export interface CumulativePoint {
  value: number
  // Incidents with customers_affected <= value, and those incidents'
  // customers_affected summed.
  count: number
  customersTotal: number
}

// The exact cumulative distribution: one point per distinct value, instead
// of per bucket. A cumulative chart doesn't need bucketing to be readable,
// and skipping it means the line is exact at every step.
export function cumulativePoints(values: number[]): CumulativePoint[] {
  const points: CumulativePoint[] = []
  let count = 0
  let customersTotal = 0
  for (const value of values.toSorted((a, b) => a - b)) {
    count++
    customersTotal += value
    const last = points.at(-1)
    if (last?.value === value) {
      last.count = count
      last.customersTotal = customersTotal
    } else {
      points.push({ value, count, customersTotal })
    }
  }
  return points
}
