import { useEffect, useState } from 'react'
import { fetchHeartbeat, type HeartbeatRow } from '../api/heartbeat'

// AES Ohio updates its file every 15 minutes, in quiet times and storms alike.
export const UPDATE_INTERVAL_MS = 15 * 60_000

// A stretch with no data, as chart x values (see Moment.chartMs). Each update
// we have counts for half an interval either side of it, so it sits in the
// middle of a clear band when gaps are shaded, not at the edge of one.
export interface DataGap {
  start: number
  end: number
}

// The heartbeat has a row for every update we got, whether or not incidents
// changed, so a hole in it means missing data rather than nothing happening.
// Updates drift by a few seconds, and occasionally a minute or two.
export function findDataGaps(times: number[]): DataGap[] {
  const gaps: DataGap[] = []
  for (let i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > 1.5 * UPDATE_INTERVAL_MS) {
      gaps.push({ start: times[i - 1] + UPDATE_INTERVAL_MS / 2, end: times[i] - UPDATE_INTERVAL_MS / 2 })
    }
  }
  return gaps
}

export function missedUpdates({ start, end }: DataGap): number {
  return Math.round((end - start) / UPDATE_INTERVAL_MS)
}

// The gap, if any, that takes up the time between two moments.
export function gapBetween(gaps: DataGap[], from: number, to: number): DataGap | null {
  return gaps.find((gap) => gap.start < to && gap.end > from) ?? null
}

// Feed times are naive Eastern, read as local time like everything on the
// charts' x axis.
export function heartbeatMs(row: HeartbeatRow): number {
  return new Date(row.timestamp).getTime()
}

// Empty until the heartbeat loads, or if it can't: gaps are extra context, so
// nothing should wait for them.
export function useDataGaps(): DataGap[] {
  const [gaps, setGaps] = useState<DataGap[]>([])
  useEffect(() => {
    let cancelled = false
    fetchHeartbeat()
      .then((rows) => {
        if (!cancelled) setGaps(findDataGaps(rows.map(heartbeatMs)))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  return gaps
}
