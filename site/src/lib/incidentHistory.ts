import type { Database } from 'sql.js'
import { hasAbsences } from './absences'
import type { Moment } from './moments'
import { hasPinnedLocations } from './pinnedLocations'

// What AES reported about one incident from a given commit until the next
// report.
export interface IncidentReport {
  commitId: number
  customersAffected: number
  // The feed's naive Eastern wall-clock times, e.g. "2026-09-05T09:26:00".
  outageTime: string | null
  estimateTime: string | null
  // Approximate. Where to show it, without AES's routine shifts (see
  // pinnedLocations).
  lat: number
  lng: number
  // Whether AES really moved it here, rather than shifting it as usual.
  relocated: boolean
}

export interface IncidentHistory {
  id: number
  county: string | null
  // The feed's "T", which we take to mean transmission rather than
  // distribution. AES doesn't say (see docs/schema.md).
  likelyTransmission: boolean
  firstCommit: number
  lastCommit: number
  // Commits in between that it wasn't listed at, as inclusive ranges in order.
  absences: { from: number; to: number }[]
  reports: IncidentReport[]
}

export function queryIncidentHistory(db: Database, id: number): IncidentHistory | null {
  const item = db.exec('SELECT county, indicator, _first_seen_commit, _last_seen_commit FROM item WHERE id = :id', {
    ':id': id,
  })[0]
  const pinned = hasPinnedLocations(db)
  const versions = db.exec(
    `
    SELECT v._commit, v.customers_affected, v.outage_time, v.estimate_time,
      ${pinned ? 'p.lat, p.lng, p.relocated AND p._commit = v._commit' : 'v.lat, v.lng, 0'}
    FROM item_version v
    ${
      pinned
        ? `JOIN pinned_location p ON p._item = v._item AND p._commit = (
      SELECT max(_commit) FROM pinned_location WHERE _item = v._item AND _commit <= v._commit
    )`
        : ''
    }
    -- Not a join with item: SQLite would read every version in the db first.
    WHERE v._item = (SELECT _id FROM item WHERE id = :id)
    ORDER BY v._commit
  `,
    { ':id': id },
  )[0]
  if (!item || !versions) return null
  const [county, indicator, firstCommit, lastCommit] = item.values[0]
  const absences = hasAbsences(db)
    ? db.exec(
        `
    SELECT a._from_commit, a._to_commit
    FROM absence a
    JOIN item i ON i._id = a._item
    WHERE i.id = :id
    ORDER BY a._from_commit
  `,
        { ':id': id },
      )[0]
    : undefined
  return {
    id,
    county: county as string | null,
    likelyTransmission: indicator === 'T',
    firstCommit: firstCommit as number,
    lastCommit: lastCommit as number,
    absences: (absences?.values ?? []).map(([from, to]) => ({ from: from as number, to: to as number })),
    reports: versions.values.map(([commitId, customers, outageTime, estimateTime, lat, lng, relocated]) => ({
      commitId: commitId as number,
      customersAffected: customers as number,
      outageTime: outageTime as string | null,
      estimateTime: estimateTime as string | null,
      lat: lat as number,
      lng: lng as number,
      relocated: relocated === 1,
    })),
  }
}

// The report in effect at a commit, or null if the incident wasn't listed.
export function reportAt(history: IncidentHistory, commitId: number): IncidentReport | null {
  if (commitId < history.firstCommit || commitId > history.lastCommit) return null
  if (history.absences.some(({ from, to }) => commitId >= from && commitId <= to)) return null
  return history.reports.findLast((report) => report.commitId <= commitId) ?? null
}

// The report that says where to show the incident at a commit: the one in
// effect, or the last before it if it wasn't listed then, or its first if it
// wasn't listed yet.
export function nearestReport(history: IncidentHistory, commitId: number): IncidentReport {
  const { reports } = history
  return reports.findLast((report) => report.commitId <= commitId) ?? reports[0]
}

// Just the reports where something changed, not counting routine shifts in
// location.
export function meaningfulReports(reports: IncidentReport[]): IncidentReport[] {
  return reports.filter((report, i) => {
    const previous = reports[i - 1]
    return (
      !previous ||
      report.customersAffected !== previous.customersAffected ||
      report.outageTime !== previous.outageTime ||
      report.estimateTime !== previous.estimateTime ||
      report.relocated
    )
  })
}

export interface IncidentChange {
  commitId: number
  // Null if it left the list.
  report: IncidentReport | null
  // Whether it came back to the list here.
  returned: boolean
}

// What changed and when, in order: new values, and leaving the list or coming
// back. Doesn't include leaving for good.
export function incidentChanges(history: IncidentHistory): IncidentChange[] {
  const changes = new Map<number, IncidentChange>()
  for (const report of meaningfulReports(history.reports)) {
    changes.set(report.commitId, { commitId: report.commitId, report, returned: false })
  }
  for (const { from, to } of history.absences) {
    changes.set(from, { commitId: from, report: null, returned: false })
    changes.set(to + 1, { commitId: to + 1, report: reportAt(history, to + 1), returned: true })
  }
  return [...changes.values()].sort((a, b) => a.commitId - b.commitId)
}

export interface IncidentSpan {
  // Indexes into moments of the first and last moments it was listed.
  firstIndex: number
  lastIndex: number
  // The first moment it was gone, or null if it's in the latest data.
  goneIndex: number | null
}

export function incidentSpan(history: IncidentHistory, moments: Moment[]): IncidentSpan | null {
  const firstIndex = moments.findIndex((moment) => moment.commitId === history.firstCommit)
  // Moments can share a commit, and it was still listed at all of them.
  const lastIndex = moments.findLastIndex((moment) => moment.commitId === history.lastCommit)
  if (firstIndex === -1 || lastIndex === -1) return null
  return { firstIndex, lastIndex, goneIndex: lastIndex < moments.length - 1 ? lastIndex + 1 : null }
}

export interface IncidentTotals {
  peak: number
  // As last reported, as a chart x value. Null if AES gave no start time.
  startMs: number | null
  // From the reported start until it was last seen.
  durationMs: number | null
}

export function incidentTotals(history: IncidentHistory, span: IncidentSpan, moments: Moment[]): IncidentTotals {
  const { outageTime } = history.reports[history.reports.length - 1]
  const startMs = outageTime ? naiveMs(outageTime) : null
  return {
    peak: Math.max(...history.reports.map((report) => report.customersAffected)),
    startMs,
    durationMs: startMs === null ? null : moments[span.lastIndex].chartMs - startMs,
  }
}

// e.g. "Van Wert County". The feed's names are all capitals, and sometimes
// missing.
export function countyLabel({ county }: IncidentHistory): string | null {
  if (!county) return null
  return `${county.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())} County`
}

// A naive Eastern time as a chart x value, comparable to Moment.chartMs (see
// easternWallClockMs).
export function naiveMs(time: string): number {
  return new Date(time).getTime()
}

const DISPLAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

// e.g. "Sep 9, 6:23 PM", Eastern: chartMs already reads as Eastern wall-clock
// time in the viewer's timezone.
export function formatChartMs(chartMs: number): string {
  return DISPLAY.format(chartMs)
}

// e.g. "45 min", "8 h 36 min", "2 days 3 h". Rounds down, so it agrees with
// the difference between two times shown to the minute.
export function formatDuration(ms: number): string {
  const minutes = Math.max(Math.floor(ms / 60_000), 0)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
  const days = Math.floor(hours / 24)
  const dayText = `${days} day${days === 1 ? '' : 's'}`
  return hours % 24 === 0 ? dayText : `${dayText} ${hours % 24} h`
}
