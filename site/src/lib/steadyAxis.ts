// Keeps the charts' axes from jumping around as time passes. While playing, they
// follow a smooth curve worked out ahead of time, so they grow before a spike
// and ride over the dips between them. Otherwise they end at a round number.
import type { RefObject } from 'react'
import type { Database } from 'sql.js'
import { queryAbsences } from './absences'
import type { EstimateReports } from './estimates'
import { firstMomentFrom, lastMomentIndexBy, type Moment } from './moments'
import type { TimeRange } from './timeRange'

// Rounds up to 10, 20, 30, 40, 50, 70, 100, 120, 150, 200 and so on, or to
// least if that's more.
export function axisEnd(value: number, least: number): number {
  const target = Math.max(value, least)
  let power = 1
  while (power * 20 < target) power *= 10
  return [1, 2, 3, 4, 5, 7, 10, 12, 15, 20].map((digit) => digit * power).find((end) => end >= target)!
}

// Rounds up to 1, 2, 5, 10, 20, 50 and so on, for steps that go evenly into
// round numbers.
export function roundStep(value: number): number {
  let power = 1
  while (power * 10 < value) power *= 10
  return [1, 2, 5, 10].map((digit) => digit * power).find((step) => step >= value)!
}

// The range being played, and how far along it is.
export interface Played extends TimeRange {
  easeMs: number
  // As a chart x value, updated every frame. Null when not playing.
  position: RefObject<number | null>
}

// A value for any time, as a chart x value.
export type Curve = (ms: number) => number

// About 20 for each second of playback.
const SAMPLES = 600

// A smooth curve over the top of a value that changes from moment to moment,
// for an axis to follow through a range. Never below the value or least. It
// takes easeMs to rise before the value does, or to fall after.
//
// It's the highest value nearby, averaged over the same distance: each of
// those highs covers the time in the middle, so their average does too. In
// logarithms, so that going from 20 to 200 takes as long as 200 to 2,000.
export function smoothCeiling(
  moments: Moment[],
  { start, end, easeMs }: TimeRange & { easeMs: number },
  valueAt: (index: number) => number,
  least: number,
): Curve {
  const step = (end - start) / SAMPLES
  const radius = Math.max(1, Math.round(easeMs / 2 / step))
  // Enough past the ends of the range for everything that affects it.
  const margin = 2 * radius + 2
  const origin = start - margin * step

  // The highest during each step, counting the one still in effect from before.
  const highs: number[] = []
  let index = lastMomentIndexBy(moments, origin)
  for (let i = 0; i <= SAMPLES + 2 * margin; i++) {
    let high = Math.max(valueAt(index), least)
    while (index + 1 < moments.length && moments[index + 1].chartMs < origin + (i + 1) * step) {
      index++
      high = Math.max(high, valueAt(index))
    }
    highs.push(Math.log(high))
  }
  const nearby = highs.map((_, i) => Math.max(...highs.slice(Math.max(i - radius - 1, 0), i + radius + 2)))
  const weights = Array.from({ length: 2 * radius + 1 }, (_, i) => 1 + Math.cos((Math.PI * (i - radius)) / (radius + 1)))
  const totalWeight = weights.reduce((a, b) => a + b)
  const curve = nearby.map((_, i) => {
    const sum = weights.reduce((total, weight, k) => {
      const at = Math.min(Math.max(i + k - radius, 0), nearby.length - 1)
      return total + weight * nearby[at]
    }, 0)
    return sum / totalWeight
  })

  return (ms) => {
    const at = Math.min(Math.max((ms - origin) / step, 0), curve.length - 1)
    const before = Math.floor(at)
    const after = Math.min(before + 1, curve.length - 1)
    // Rounding errors mustn't take it below the value.
    return Math.exp(curve[before] + (curve[after] - curve[before]) * (at - before)) * (1 + 1e-9)
  }
}

// What was listed at a moment: the same incidents as queryIncidentsAt, which
// is too slow for every moment in a range.
export interface ListedSizes {
  // Customers affected, for each incident.
  sizes: number[]
  customers: number
  largest: number
}

export function listedSizes(db: Database, all: EstimateReports, moments: Moment[]): ListedSizes[] {
  const listed = moments.map((): ListedSizes => ({ sizes: [], customers: 0, largest: 0 }))
  const absences = queryAbsences(db)
  for (const [id, { lastCommit, reports }] of all) {
    const away = absences.get(id) ?? []
    let report = 0
    for (let index = firstMomentFrom(moments, reports[0].commitId); index < moments.length; index++) {
      const { commitId } = moments[index]
      if (commitId > lastCommit) break
      while (reports[report + 1]?.commitId <= commitId) report++
      if (away.some(({ from, to }) => commitId >= from && commitId <= to)) continue
      const { customersAffected } = reports[report]
      const at = listed[index]
      at.sizes.push(customersAffected)
      at.customers += customersAffected
      at.largest = Math.max(at.largest, customersAffected)
    }
  }
  return listed
}
