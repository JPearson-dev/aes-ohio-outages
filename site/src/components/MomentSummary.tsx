import { useMemo } from 'react'
import { queryIncidentsAt } from '../lib/incidents'
import { MOMENT_MARKER_COLOR } from '../lib/momentMarker'
import { formatMoment, type Moment } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './MomentSummary.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

function plural(count: number, noun: string): string {
  return `${numberFormat.format(count)} ${noun}${count === 1 ? '' : 's'}`
}

interface MomentSummaryProps {
  dbState: HistoryDbState
  moment: Moment | undefined
  isLatest: boolean
  // Where to see more about this moment.
  exploreHref: string
}

// One line about the selected moment, and the way to its details.
export function MomentSummary({ dbState, moment, isLatest, exploreHref }: MomentSummaryProps) {
  const incidents = useMemo(
    () => (dbState.status === 'ready' && moment ? queryIncidentsAt(dbState.db, moment.commitId) : []),
    [dbState, moment],
  )
  if (dbState.status === 'error') return <p className={styles.summary}>Couldn't load incident data: {dbState.message}</p>
  if (!moment) return <p className={styles.summary}>Loading incident data…</p>
  const customers = incidents.reduce((sum, incident) => sum + incident.customersAffected, 0)

  return (
    <div className={styles.summary}>
      <p aria-live="polite">
        {/* Matches the line that marks this time on the charts. */}
        <span className={styles.marker} style={{ background: MOMENT_MARKER_COLOR }} aria-hidden="true" />
        <strong>
          {isLatest && 'Latest: '}
          {formatMoment(moment)}
        </strong>
        <br />
        {plural(incidents.length, 'incident')}, {plural(customers, 'customer')} affected
      </p>
      <a href={exploreHref}>Explore this time →</a>
    </div>
  )
}
