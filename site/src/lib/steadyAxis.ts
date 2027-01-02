// Keeps the charts' axes from changing all the time as time passes. Each axis
// ends at a round number, and while playing, at one that also covers what's
// shortly before and after, so that it grows ahead of a spike and rides over
// the dips between them.
import type { Database } from 'sql.js'
import { queryAbsences } from './absences'
import type { EstimateReports } from './estimates'
import { firstMomentFrom, lastMomentIndexBy, type Moment } from './moments'

// Rounds up to 10, 20, 30, 40, 50, 70 100, 120, 150, 200 and so on, or to least if that's more.
export function axisEnd(value: number, least: number): number {
  const target = Math.max(value, least)
  let power = 1
  while (power * 20 < target) power *= 10
  return [1, 2, 3, 4, 5, 7, 10, 12, 15, 20 ].map((digit) => digit * power).find((end) => end >= target)!
}

export interface IndexRange {
  from: number
  to: number
}

// The moments up to holdMs either side of one. Just that one if it's 0.
export function momentsAround(moments: Moment[], index: number, holdMs: number): IndexRange {
  if (holdMs === 0) return { from: index, to: index }
  const { chartMs } = moments[index]
  return {
    from: Math.min(lastMomentIndexBy(moments, chartMs - holdMs), index),
    to: Math.max(lastMomentIndexBy(moments, chartMs + holdMs), index),
  }
}

export function highestIn({ from, to }: IndexRange, valueAt: (index: number) => number): number {
  let highest = 0
  for (let index = from; index <= to; index++) highest = Math.max(highest, valueAt(index))
  return highest
}

// What was listed at a moment: the same incidents as queryIncidentsAt, which
// is too slow for every moment around one at each step.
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
