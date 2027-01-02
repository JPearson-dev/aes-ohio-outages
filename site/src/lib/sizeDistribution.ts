import type { Database } from 'sql.js'
import { queryIncidentsAt } from './incidents'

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

// The sizes the x axis covers. It always starts at 1, so that it holds still at
// that end as time passes, and goes to at least 10, so that one bar doesn't
// fill the chart when every incident is small.
export function sizeRange(values: number[]): { min: number; max: number } {
  // Below 1 is only a guard: customers_affected is always at least 1 in
  // practice.
  return { min: Math.min(1, ...values), max: Math.max(10, ...values) }
}

// Splits sizeRange into equal-width integer ranges and
// counts how many values fall in each - the linear-width counterpart to
// logBuckets.
//
// Bucket width is rounded up to a whole number (values are integers, so a
// fractional width would just be a linear width that under-covers the
// range), and the bucket count is capped at both maxBuckets and the number
// of integers in range - a range of 12 should make 12 buckets, not
// maxBuckets worth of mostly-empty ones.
export function linearBuckets(values: number[], maxBuckets = 50): SizeDistributionBucket[] {
  if (values.length === 0) return []

  const { min, max } = sizeRange(values)
  const range = max - min + 1
  const bucketCount = Math.min(maxBuckets, range)
  const width = Math.ceil(range / bucketCount)

  const buckets: SizeDistributionBucket[] = []
  for (let start = min; start <= max; start += width) {
    buckets.push({ start, end: Math.min(start + width - 1, max), count: 0, customersTotal: 0 })
  }

  for (const value of values) {
    const index = Math.min(buckets.length - 1, Math.floor((value - min) / width))
    buckets[index].count++
    buckets[index].customersTotal += value
  }

  return buckets
}

// Splits sizeRange into geometrically growing integer
// ranges - narrow at the small end, where most incidents are, and wide at
// the large end - so a log-scale x axis still shows equal-width bars.
//
// Geometric edges are rounded up to integers, so near the small end several
// edges can round to the same integer and leave a bucket with no integers
// in it. Those are dropped, and the bucket count k is raised until just
// before the surviving buckets would exceed maxBuckets, so the chart keeps
// close to maxBuckets bars instead of losing the dropped ones. A range with
// no more than maxBuckets integers has nothing to compress, so it falls
// back to linearBuckets' one-bucket-per-integer.
export function logBuckets(values: number[], maxBuckets = 50): SizeDistributionBucket[] {
  if (values.length === 0) return []

  const { min, max } = sizeRange(values)
  const range = max - min + 1
  // A geometric series can't start from 0 or below.
  if (min < 1 || range <= maxBuckets) return linearBuckets(values, maxBuckets)

  let ranges = geometricRanges(min, max, maxBuckets)
  for (let k = maxBuckets + 1; k <= range; k++) {
    const next = geometricRanges(min, max, k)
    if (next.length > maxBuckets) break
    ranges = next
  }

  const buckets = ranges.map((r) => ({ ...r, count: 0, customersTotal: 0 }))
  for (const value of values) {
    const bucket = buckets[findBucketIndex(buckets, value)]
    bucket.count++
    bucket.customersTotal += value
  }
  return buckets
}

// The k geometric ranges covering [min, max], minus any that contain no
// integers. Edge j is min * ((max + 1) / min)^(j / k), so edge 0 is min and
// edge k is max + 1, and range j holds the integers in [edge j, edge j+1).
function geometricRanges(min: number, max: number, k: number): { start: number; end: number }[] {
  const ratio = (max + 1) / min
  const ranges: { start: number; end: number }[] = []
  let start = min
  for (let j = 1; j <= k; j++) {
    // The epsilon keeps floating-point error (an edge meant to be exactly 10
    // computing as 10.000000000002) from pushing ceil up a whole integer.
    const end = j === k ? max : Math.ceil(min * ratio ** (j / k) - 1e-9) - 1
    if (end >= start) {
      ranges.push({ start, end })
      start = end + 1
    }
  }
  return ranges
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
