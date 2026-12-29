/**
 * Side panel contents: the incidents at the selected moment that can't be on
 * the map, because AES Ohio gave no usable location (see docs/schema.md).
 */
import {
  countyLabel,
  formatChartMs,
  formatDuration,
  incidentSpan,
  incidentTotals,
  reportAt,
  type IncidentHistory,
} from '../lib/incidentHistory'
import type { Moment } from '../lib/moments'
import styles from './IncidentPanel.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

interface UnlocatedIncidentsProps {
  histories: IncidentHistory[]
  moments: Moment[]
  moment: Moment
  onOpen: (id: number) => void
}

export function UnlocatedIncidents({ histories, moments, moment, onOpen }: UnlocatedIncidentsProps) {
  const time = formatChartMs(moment.chartMs)
  if (histories.length === 0) return <p className={styles.status}>Every incident at {time} has a location.</p>

  const rows = histories
    .map((history) => {
      const span = incidentSpan(history, moments)
      return {
        history,
        customers: reportAt(history, moment.commitId)?.customersAffected ?? 0,
        totals: span && incidentTotals(history, span, moments),
      }
    })
    .sort((a, b) => b.customers - a.customers || a.history.id - b.history.id)

  return (
    <>
      <p className={styles.status}>
        At {time}. AES Ohio didn't give usable locations for these, so they aren't on the map.
      </p>
      <table className={`${styles.changes} ${styles.list}`}>
        <thead>
          <tr>
            <th scope="col">Incident</th>
            <th scope="col">Customers</th>
            <th scope="col">Peak</th>
            <th scope="col">Duration</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ history, customers, totals }) => (
            <tr key={history.id}>
              <td>
                <button type="button" onClick={() => onOpen(history.id)}>
                  {history.id}
                </button>
                <span className={styles.note}>{countyLabel(history) ?? 'County not given'}</span>
              </td>
              <td>{numberFormat.format(customers)}</td>
              <td>{totals ? numberFormat.format(totals.peak) : '–'}</td>
              <td>{totals && totals.durationMs !== null ? formatDuration(totals.durationMs) : 'Unknown'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.footnote}>
        Customers are at the selected time. Peak and duration cover everything we've seen of the incident, including
        after that time.
      </p>
    </>
  )
}
