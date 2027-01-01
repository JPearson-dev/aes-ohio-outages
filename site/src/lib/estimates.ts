// AES's expected restoration times: what they said would happen to the
// incidents listed at one moment, and what did. How they behave is in
// docs/estimates.md.
import type { Database } from 'sql.js'
import { UPDATE_INTERVAL_MS } from './dataGaps'
import { naiveMs } from './incidentHistory'
import { queryIncidentsAt } from './incidents'
import type { Moment } from './moments'

const HOUR_MS = 60 * 60_000
// Nearly all estimates are within 12 hours, and all so far within 18. Two
// lengths, rather than one that fits, so the axis mostly holds still.
const SPANS_MS = [12 * HOUR_MS, 24 * HOUR_MS]

export interface EstimatedIncident {
  customersAffected: number
  // As a chart x value (see Moment.chartMs). Null if AES gave none.
  estimateMs: number | null
  // The last commit it was listed at.
  lastCommit: number
  laterReports: EstimateReport[]
}

export interface EstimateReport {
  commitId: number
  customersAffected: number
  estimateMs: number | null
}

// Each incident's reports, by ID, in order: its first, and those where its
// customers or estimate changed.
export type EstimateReports = Map<number, { lastCommit: number; reports: EstimateReport[] }>

// All of them at once. Most versions in the db only record a routine shift in
// location, and reading through those at each step while time plays is slow.
export function queryEstimateReports(db: Database): EstimateReports {
  const result = db.exec(`
    SELECT i.id, i._last_seen_commit, v._commit, v.customers_affected, v.estimate_time
    FROM (
      SELECT _item, _commit, customers_affected, estimate_time,
        lag(customers_affected) OVER versions AS previous_customers,
        lag(estimate_time) OVER versions AS previous_estimate,
        lag(_commit) OVER versions AS previous_commit
      FROM item_version
      WINDOW versions AS (PARTITION BY _item ORDER BY _commit)
    ) v
    JOIN item i ON i._id = v._item
    WHERE v.previous_commit IS NULL
      OR v.customers_affected IS NOT v.previous_customers
      OR v.estimate_time IS NOT v.previous_estimate
    ORDER BY v._commit
  `)[0]
  const all: EstimateReports = new Map()
  for (const [id, lastCommit, commitId, customers, estimate] of result?.values ?? []) {
    let incident = all.get(id as number)
    if (!incident) all.set(id as number, (incident = { lastCommit: lastCommit as number, reports: [] }))
    incident.reports.push({
      commitId: commitId as number,
      customersAffected: customers as number,
      estimateMs: estimate === null ? null : naiveMs(estimate as string),
    })
  }
  return all
}

// Every incident active at a commit, with its estimate as it stood then.
export function queryEstimatesAt(db: Database, all: EstimateReports, commitId: number): EstimatedIncident[] {
  return queryIncidentsAt(db, commitId).map(({ id, customersAffected }) => {
    const { lastCommit, reports } = all.get(id)!
    return {
      customersAffected,
      estimateMs: reports.findLast((report) => report.commitId <= commitId)?.estimateMs ?? null,
      lastCommit,
      laterReports: reports.filter((report) => report.commitId > commitId),
    }
  })
}

export interface Amount {
  incidents: number
  customers: number
}

export interface OutlookPoint {
  ms: number
  // Still out if every estimate is right. Counts those without a usable one.
  expected: Amount
  // From later updates. Null past the end of the data.
  later: {
    // Still listed.
    remaining: Amount
    // The part of those whose estimate passed after the selected moment. Not
    // the difference between remaining and expected, since others end early.
    late: Amount
  } | null
}

export interface Outlook {
  total: Amount
  noEstimate: Amount
  // Their estimate had already passed at the selected moment.
  alreadyPassed: Amount
  // Each holds until the next one.
  points: OutlookPoint[]
  endMs: number
}

function addUp(incidents: EstimatedIncident[], customers = (incident: EstimatedIncident) => incident.customersAffected): Amount {
  return { incidents: incidents.length, customers: incidents.reduce((sum, incident) => sum + customers(incident), 0) }
}

// Takes any of the incidents from queryEstimatesAt, so a group of them can
// have an outlook of its own.
//
// An incident counts as still out until it leaves the list for good, even if
// it was missing for a while in between.
export function estimateOutlook(incidents: EstimatedIncident[], moments: Moment[], selectedIndex: number): Outlook {
  const nowMs = moments[selectedIndex].chartMs
  const isAhead = ({ estimateMs }: EstimatedIncident) => estimateMs !== null && estimateMs > nowMs
  const furthestMs = incidents.reduce((furthest, { estimateMs }) => Math.max(furthest, estimateMs ?? nowMs), nowMs)
  const spanMs = SPANS_MS.find((span) => nowMs + span >= furthestMs) ?? SPANS_MS[SPANS_MS.length - 1]
  const endMs = nowMs + spanMs

  // Times can repeat or step backward (see momentKeys); those are skipped.
  const updates = [moments[selectedIndex]]
  for (let i = selectedIndex + 1; i < moments.length && moments[i].chartMs <= endMs; i++) {
    if (moments[i].chartMs > updates[updates.length - 1].chartMs) updates.push(moments[i])
  }
  const lastMs = moments[moments.length - 1].chartMs
  const isLatest = selectedIndex === moments.length - 1
  const knownUntilMs = isLatest ? -Infinity : Math.min(lastMs, endMs)

  const times = new Set([...updates.map(({ chartMs }) => chartMs), endMs])
  for (const { estimateMs } of incidents) {
    if (estimateMs !== null && estimateMs > nowMs && estimateMs <= endMs) times.add(estimateMs)
  }
  // So there's somewhere to point at past the end of the data.
  for (let ms = updates[updates.length - 1].chartMs + UPDATE_INTERVAL_MS; ms < endMs; ms += UPDATE_INTERVAL_MS) times.add(ms)

  let update = 0
  const points = [...times]
    .sort((a, b) => a - b)
    .map((ms): OutlookPoint => {
      while (update < updates.length - 1 && updates[update + 1].chartMs <= ms) update++
      const expected = addUp(incidents.filter((incident) => !isAhead(incident) || incident.estimateMs! > ms))
      if (ms > knownUntilMs) return { ms, expected, later: null }
      const { commitId } = updates[update]
      const customersThen = ({ customersAffected, laterReports }: EstimatedIncident) =>
        laterReports.findLast((report) => report.commitId <= commitId)?.customersAffected ?? customersAffected
      const remaining = incidents.filter(({ lastCommit }) => lastCommit >= commitId)
      const late = remaining.filter((incident) => isAhead(incident) && incident.estimateMs! <= ms)
      return { ms, expected, later: { remaining: addUp(remaining, customersThen), late: addUp(late, customersThen) } }
    })

  return {
    total: addUp(incidents),
    noEstimate: addUp(incidents.filter(({ estimateMs }) => estimateMs === null)),
    alreadyPassed: addUp(incidents.filter(({ estimateMs }) => estimateMs !== null && estimateMs <= nowMs)),
    points,
    endMs,
  }
}

// Fewer than this at once is routine.
const MASS_CHANGE_MIN = 10

interface ChangeCounts {
  added: number
  removed: number
  later: number
  earlier: number
}

// An update where many incidents' estimates changed.
export interface MassChange extends ChangeCounts {
  // Index into moments.
  index: number
}

export function massChangeSize({ added, removed, later, earlier }: ChangeCounts): number {
  return added + removed + later + earlier
}

// All of them, in order. A new incident's first estimate isn't a change.
export function findMassChanges(all: EstimateReports, moments: Moment[]): MassChange[] {
  const byCommit = new Map<number, ChangeCounts>()
  for (const { reports } of all.values()) {
    for (let i = 1; i < reports.length; i++) {
      const [before, after] = [reports[i - 1].estimateMs, reports[i].estimateMs]
      if (before === after) continue
      const { commitId } = reports[i]
      let change = byCommit.get(commitId)
      if (!change) byCommit.set(commitId, (change = { added: 0, removed: 0, later: 0, earlier: 0 }))
      if (before === null) change.added++
      else if (after === null) change.removed++
      else if (after > before) change.later++
      else change.earlier++
    }
  }
  return [...byCommit]
    .filter(([, change]) => massChangeSize(change) >= MASS_CHANGE_MIN)
    .map(([commitId, change]) => ({
      // Moments can share a commit, but it only changed at the first.
      index: moments.findIndex((moment) => moment.commitId === commitId),
      ...change,
    }))
    .filter(({ index }) => index !== -1)
    .sort((a, b) => a.index - b.index)
}

// The biggest one after one moment, up to and including another.
export function biggestMassChange(changes: MassChange[], afterIndex: number, upToIndex: number): MassChange | null {
  return changes
    .filter(({ index }) => index > afterIndex && index <= upToIndex)
    .reduce<MassChange | null>((biggest, each) => (biggest && massChangeSize(biggest) >= massChangeSize(each) ? biggest : each), null)
}

// e.g. "+35 · −4 · 12 later · 3 earlier"
export function massChangeText({ added, removed, later, earlier }: MassChange): string {
  return [
    added > 0 && `+${added}`,
    removed > 0 && `−${removed}`,
    later > 0 && `${later} later`,
    earlier > 0 && `${earlier} earlier`,
  ]
    .filter(Boolean)
    .join(' · ')
}
