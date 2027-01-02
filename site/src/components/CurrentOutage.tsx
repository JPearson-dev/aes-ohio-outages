/**
 * The outage going on at the latest update, if there is one. Shows nothing
 * otherwise.
 */
import { useMemo } from 'react'
import { UPDATE_INTERVAL_MS } from '../lib/dataGaps'
import type { Moment } from '../lib/moments'
import { findOutages, type Outage } from '../lib/outages'
import { useHeartbeat } from '../lib/useHeartbeat'
import type { HistoryDbState } from '../lib/useHistoryDb'
import { OutageCard } from './OutageCard'

// Without an update for this long, it may well be over.
const STALE_MS = 4 * UPDATE_INTERVAL_MS

interface CurrentOutageProps {
  dbState: HistoryDbState
  moments: Moment[]
  hrefFor: (outage: Outage) => string
}

export function CurrentOutage({ dbState, moments, hrefFor }: CurrentOutageProps) {
  const heartbeat = useHeartbeat()
  const points = heartbeat.status === 'ready' ? heartbeat.points : null
  const outage = useMemo(() => points && findOutages(points).find(({ ongoing }) => ongoing), [points])
  if (heartbeat.status !== 'ready' || !outage) return null

  return (
    <section>
      <h2>{heartbeat.loadedMs - outage.end > STALE_MS ? 'Ongoing at the Last Update' : 'Happening Now'}</h2>
      <OutageCard
        outage={outage}
        points={heartbeat.points}
        highest={outage.peak}
        dbState={dbState}
        moments={moments}
        href={hrefFor(outage)}
      />
    </section>
  )
}
