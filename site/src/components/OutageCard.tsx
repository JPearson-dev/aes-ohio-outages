/**
 * One detected outage. Opens Explore at its peak, with the time bar set to the
 * outage.
 */
import { formatChartMs, formatDuration } from '../lib/incidentHistory'
import { countIncidentsDuring } from '../lib/incidents'
import { nearestMomentIndex, type Moment } from '../lib/moments'
import { rangeForOutage, type Outage } from '../lib/outages'
import { linePaths, peaksInRange, type TimePoint } from '../lib/timeRange'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './OutageCard.module.css'

const WIDTH = 200
const HEIGHT = 48

const numberFormat = new Intl.NumberFormat('en-US')
const roughFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 })
const rangeFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

// Null until the history db has loaded, or if it doesn't go that far yet: it's
// rebuilt about daily, while the totals are current.
function incidentsDuring({ start, end }: Outage, dbState: HistoryDbState, moments: Moment[]): number | null {
  const latest = moments.at(-1)
  if (dbState.status !== 'ready' || !latest || latest.chartMs < end) return null
  const commitAt = (ms: number) => moments[nearestMomentIndex(moments, ms)].commitId
  return countIncidentsDuring(dbState.db, commitAt(start), commitAt(end))
}

interface OutageCardProps {
  outage: Outage
  points: TimePoint[]
  // Top of the small chart, for heights to compare between cards.
  highest: number
  dbState: HistoryDbState
  moments: Moment[]
  href: string
}

export function OutageCard({ outage, points, highest, dbState, moments, href }: OutageCardProps) {
  const { start, end, peak, customerHours, kind, startKnown, endKnown, ongoing } = outage
  const around = rangeForOutage(outage)
  // Nothing comes after one that's ongoing.
  const range = ongoing ? { ...around, end } : around
  const { line, area } = linePaths(peaksInRange(points, range, WIDTH), range, highest, WIDTH, HEIGHT)
  // Explore would open at some time before the outage.
  const latest = moments.at(-1)
  const tooNew = latest !== undefined && latest.chartMs < start
  const notes = [
    ongoing && `Last updated ${formatChartMs(end)}.`,
    !startKnown && (start === points[0].ms ? 'Began before our data does.' : 'May have begun earlier: data is missing just before.'),
    !ongoing && !endKnown && 'May have ended later: data is missing just after.',
    tooNew && 'Details after the next daily update.',
  ].filter(Boolean)

  const duration = formatDuration(Math.round((end - start) / 60_000) * 60_000)
  const incidents = ongoing ? null : incidentsDuring(outage, dbState, moments)
  const stats = [
    ...(ongoing ? [['Customers out now', numberFormat.format(points[points.length - 1].value)]] : []),
    [ongoing ? 'So far' : 'Lasted', duration],
    ['Peak customers', numberFormat.format(peak)],
    ['Customer-hours', `~${roughFormat.format(customerHours)}`],
    // Not yet known for an ongoing one.
    ...(ongoing ? [] : [['Incidents', incidents === null ? '–' : numberFormat.format(incidents)]]),
  ]

  const contents = (
    <>
      <div>
        <strong>{ongoing ? `Since ${formatChartMs(start)}` : rangeFormat.formatRange(start, end)}</strong>
        {notes.length > 0 && <span className={styles.note}>{notes.join(' ')}</span>}
      </div>
      <svg className={styles.chart} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <path className={styles.area} d={area} />
        <path className={styles.line} d={line} />
      </svg>
      <dl className={styles.stats}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
  const shared = { className: styles.card, 'data-ongoing': ongoing, 'data-band': kind }
  return tooNew ? (
    <div {...shared}>{contents}</div>
  ) : (
    <a {...shared} href={href}>
      {contents}
    </a>
  )
}
