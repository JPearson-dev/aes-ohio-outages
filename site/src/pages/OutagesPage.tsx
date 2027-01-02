/**
 * The outages we've detected, newest first, with any that's going on now above
 * the rest.
 */
import { useMemo } from 'react'
import { CurrentOutage } from '../components/CurrentOutage'
import { OutageCard } from '../components/OutageCard'
import { OUTAGE_RULES } from '../config'
import type { Moment } from '../lib/moments'
import { findOutages, type Outage } from '../lib/outages'
import { useHeartbeat } from '../lib/useHeartbeat'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './OutagesPage.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

interface OutagesPageProps {
  dbState: HistoryDbState
  moments: Moment[]
  hrefFor: (outage: Outage) => string
}

export function OutagesPage({ dbState, moments, hrefFor }: OutagesPageProps) {
  const heartbeat = useHeartbeat()
  const points = heartbeat.status === 'ready' ? heartbeat.points : null
  const outages = useMemo(() => (points ? findOutages(points).reverse() : []), [points])

  if (heartbeat.status === 'error') return <p className={styles.status}>Couldn't load outages: {heartbeat.message}</p>
  if (!points) return <p className={styles.status}>Loading outages…</p>

  const groups = [
    {
      kind: 'major' as const,
      title: 'Major outages',
      about: `${numberFormat.format(OUTAGE_RULES.majorCustomerHours)} customer-hours or more: customers out, multiplied by how long.`,
    },
    { kind: 'smaller' as const, title: 'Smaller outages', about: 'Fewer customer-hours than that.' },
  ]

  return (
    <>
      <CurrentOutage dbState={dbState} moments={moments} hrefFor={hrefFor} />
      <h2>Outages</h2>
      <p className={styles.intro}>
        Times when {numberFormat.format(OUTAGE_RULES.minPeak)} or more customers were out at once, from when the total
        passed {OUTAGE_RULES.low} until it fell back below. They're found from the total for all of AES Ohio, so one can
        have several causes.
      </p>
      {groups.map(({ kind, title, about }) => {
        const inGroup = outages.filter((outage) => outage.kind === kind && !outage.ongoing)
        const highest = Math.max(...inGroup.map(({ peak }) => peak), 1)
        return (
          <section key={kind} className={styles.group}>
            <h3 data-band={kind}>
              {title} ({inGroup.length})
            </h3>
            <p className={styles.about}>{about}</p>
            <ul className={styles.list}>
              {inGroup.map((outage) => (
                <li key={outage.start}>
                  <OutageCard
                    outage={outage}
                    points={points}
                    highest={highest}
                    dbState={dbState}
                    moments={moments}
                    href={hrefFor(outage)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
