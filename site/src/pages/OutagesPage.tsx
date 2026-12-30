/**
 * The outages we've detected, newest first. Each opens Explore at its peak,
 * with the time bar set to the outage.
 */
import { useMemo } from 'react'
import { OUTAGE_RULES } from '../config'
import { formatDuration } from '../lib/incidentHistory'
import { countIncidentsDuring } from '../lib/incidents'
import { nearestMomentIndex, type Moment } from '../lib/moments'
import { findOutages, rangeForOutage, type Outage } from '../lib/outages'
import { linePaths, peaksInRange, type TimePoint } from '../lib/timeRange'
import { useHeartbeat } from '../lib/useHeartbeat'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './OutagesPage.module.css'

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
      <h2>Outages</h2>
      <p className={styles.intro}>
        Times when {numberFormat.format(OUTAGE_RULES.minPeak)} or more customers were out at once, from when the total
        passed {OUTAGE_RULES.low} until it fell back below. They're found from the total for all of AES Ohio, so one can
        have several causes.
      </p>
      {groups.map(({ kind, title, about }) => {
        const inGroup = outages.filter((outage) => outage.kind === kind)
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
                    incidents={incidentsDuring(outage, dbState, moments)}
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
  // Top of the small chart, shared by the group so heights compare.
  highest: number
  incidents: number | null
  href: string
}

function OutageCard({ outage, points, highest, incidents, href }: OutageCardProps) {
  const { start, end, peak, customerHours, startKnown, endKnown } = outage
  const range = rangeForOutage(outage)
  const { line, area } = linePaths(peaksInRange(points, range, WIDTH), range, highest, WIDTH, HEIGHT)
  const ongoing = end === points[points.length - 1].ms
  const notes = [
    !startKnown && (start === points[0].ms ? 'Began before our data does.' : 'May have begun earlier: data is missing just before.'),
    ongoing ? 'Ongoing as of the latest data.' : !endKnown && 'May have ended later: data is missing just after.',
  ].filter(Boolean)

  return (
    <a className={styles.card} href={href}>
      <div className={styles.when}>
        <strong>{rangeFormat.formatRange(start, end)}</strong>
        {notes.length > 0 && <span className={styles.note}>{notes.join(' ')}</span>}
      </div>
      <svg className={styles.chart} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <path className={styles.area} d={area} />
        <path className={styles.line} d={line} />
      </svg>
      <dl className={styles.stats}>
        <div>
          <dt>Lasted</dt>
          <dd>{formatDuration(Math.round((end - start) / 60_000) * 60_000)}</dd>
        </div>
        <div>
          <dt>Peak customers</dt>
          <dd>{numberFormat.format(peak)}</dd>
        </div>
        <div>
          <dt>Customer-hours</dt>
          <dd>~{roughFormat.format(customerHours)}</dd>
        </div>
        <div>
          <dt>Incidents</dt>
          <dd>{incidents === null ? '–' : numberFormat.format(incidents)}</dd>
        </div>
      </dl>
    </a>
  )
}
