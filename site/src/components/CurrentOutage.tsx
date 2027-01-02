/**
 * The outage going on at the latest update, if there is one. Shows nothing
 * otherwise.
 */
import { useMemo } from 'react'
import { AES_OUTAGE_PHONE, AES_REPORT_URL } from '../config'
import { UPDATE_INTERVAL_MS } from '../lib/dataGaps'
import type { Moment } from '../lib/moments'
import { findOutages, type Outage } from '../lib/outages'
import { useHeartbeat } from '../lib/useHeartbeat'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './CurrentOutage.module.css'
import { ExternalLink } from './ExternalLink'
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
      <p className={styles.report}>
        Is your power out? This site can't take reports: <ExternalLink href={AES_REPORT_URL}>tell AES Ohio</ExternalLink> or call{' '}
        <a href={AES_OUTAGE_PHONE.href}>{AES_OUTAGE_PHONE.label}</a>.
      </p>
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
