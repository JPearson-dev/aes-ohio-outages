import { useEffect, useState } from 'react'
import { fetchHeartbeat } from '../api/heartbeat'
import { heartbeatMs } from './dataGaps'
import { easternWallClockMs } from './moments'
import type { TimePoint } from './timeRange'

export type HeartbeatState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  // Customers affected at each update.
  // And when they were loaded, as a chart x value.
  | { status: 'ready'; points: TimePoint[]; loadedMs: number }

export function useHeartbeat(): HeartbeatState {
  const [state, setState] = useState<HeartbeatState>({ status: 'loading' })
  useEffect(() => {
    let cancelled = false
    fetchHeartbeat()
      .then((rows) => {
        const points = rows.map((row) => ({ ms: heartbeatMs(row), value: row.totalCustomersAffected }))
        if (!cancelled) setState({ status: 'ready', points, loadedMs: easternWallClockMs(new Date()) })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : 'Unknown error' })
      })
    return () => {
      cancelled = true
    }
  }, [])
  return state
}
