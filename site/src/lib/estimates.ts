// AES's expected restoration times: what they said would happen to the
// incidents listed at one moment, and what did. How they behave is in
// docs/estimates.md.
import type { Database } from 'sql.js'
import { hasAbsences } from './absences'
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
    // When the update it's from was, which can be well before in a data gap.
    updateMs: number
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
  // So there's somewhere to point at where there are no updates: in data gaps,
  // and past the end of the data.
  updates.forEach(({ chartMs }, i) => {
    const nextMs = updates[i + 1]?.chartMs ?? endMs
    for (let ms = chartMs + UPDATE_INTERVAL_MS; ms < nextMs - UPDATE_INTERVAL_MS / 2; ms += UPDATE_INTERVAL_MS) times.add(ms)
  })

  let update = 0
  const points = [...times]
    .sort((a, b) => a - b)
    .map((ms): OutlookPoint => {
      while (update < updates.length - 1 && updates[update + 1].chartMs <= ms) update++
      const expected = addUp(incidents.filter((incident) => !isAhead(incident) || incident.estimateMs! > ms))
      if (ms > knownUntilMs) return { ms, expected, later: null }
      const { commitId, chartMs: updateMs } = updates[update]
      const customersThen = ({ customersAffected, laterReports }: EstimatedIncident) =>
        laterReports.findLast((report) => report.commitId <= commitId)?.customersAffected ?? customersAffected
      const remaining = incidents.filter(({ lastCommit }) => lastCommit >= commitId)
      const late = remaining.filter((incident) => isAhead(incident) && incident.estimateMs! <= ms)
      return { ms, expected, later: { updateMs, remaining: addUp(remaining, customersThen), late: addUp(late, customersThen) } }
    })

  return {
    total: addUp(incidents),
    noEstimate: addUp(incidents.filter(({ estimateMs }) => estimateMs === null)),
    alreadyPassed: addUp(incidents.filter(({ estimateMs }) => estimateMs !== null && estimateMs <= nowMs)),
    points,
    endMs,
  }
}

const CHANGE_KINDS = ['new', 'gone', 'grew', 'shrank', 'added', 'removed', 'later', 'earlier'] as const

// What changed from one update to the next. New, gone, grew and shrank are
// about incidents, and add up to the change in total customers. The rest are
// about the estimates of incidents that were listed both times.
export type ChangeKind = (typeof CHANGE_KINDS)[number]

// How many incidents, and how many customers: everyone in them, or just the
// difference for those that grew or shrank.
export type Changes = Record<ChangeKind, Amount>

function noChanges(): Changes {
  return Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, { incidents: 0, customers: 0 }])) as Changes
}

// The changes at each moment that had any, by index. An incident that leaves
// the list and comes back is gone, then new.
export function findChanges(db: Database, all: EstimateReports, moments: Moment[]): Map<number, Changes> {
  const absences = new Map<number, { from: number; to: number }[]>()
  if (hasAbsences(db)) {
    const result = db.exec('SELECT i.id, a._from_commit, a._to_commit FROM absence a JOIN item i ON i._id = a._item')[0]
    for (const [id, from, to] of result?.values ?? []) {
      absences.set(id as number, [...(absences.get(id as number) ?? []), { from: from as number, to: to as number }])
    }
  }

  const byIndex = new Map<number, Changes>()
  const add = (commitId: number, kind: ChangeKind, customers: number) => {
    // Moments can share a commit, but it only changed at the first. There's
    // nothing before the first moment to have changed from.
    const index = firstMomentFrom(moments, commitId)
    if (index === 0 || index === moments.length) return
    let changes = byIndex.get(index)
    if (!changes) byIndex.set(index, (changes = noChanges()))
    changes[kind].incidents++
    changes[kind].customers += customers
  }

  for (const [id, { lastCommit, reports }] of all) {
    const away = absences.get(id) ?? []
    const commits = new Set([
      ...reports.map(({ commitId }) => commitId),
      ...away.flatMap(({ from, to }) => [from, to + 1]),
      lastCommit + 1,
    ])
    let before: EstimateReport | null = null
    for (const commitId of [...commits].sort((a, b) => a - b)) {
      const isListed = commitId <= lastCommit && !away.some(({ from, to }) => commitId >= from && commitId <= to)
      const after = isListed ? (reports.findLast((report) => report.commitId <= commitId) ?? null) : null
      if (!before && after) add(commitId, 'new', after.customersAffected)
      if (before && !after) add(commitId, 'gone', before.customersAffected)
      if (before && after) {
        const growth = after.customersAffected - before.customersAffected
        if (growth !== 0) add(commitId, growth > 0 ? 'grew' : 'shrank', Math.abs(growth))
        const [was, is] = [before.estimateMs, after.estimateMs]
        if (was !== is) {
          const kind = was === null ? 'added' : is === null ? 'removed' : is > was ? 'later' : 'earlier'
          add(commitId, kind, after.customersAffected)
        }
      }
      before = after
    }
  }
  return byIndex
}

// Index of the first moment with at least this commit, or the number of
// moments if there's none.
function firstMomentFrom(moments: Moment[], commitId: number): number {
  let lo = 0
  let hi = moments.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (moments[mid].commitId < commitId) lo = mid + 1
    else hi = mid
  }
  return lo
}

// Everything that changed after one moment, up to and including another.
export function changesBetween(byIndex: Map<number, Changes>, afterIndex: number, upToIndex: number): Changes {
  const sum = noChanges()
  for (let index = afterIndex + 1; index <= upToIndex; index++) {
    const changes = byIndex.get(index)
    if (!changes) continue
    for (const kind of CHANGE_KINDS) {
      sum[kind].incidents += changes[kind].incidents
      sum[kind].customers += changes[kind].customers
    }
  }
  return sum
}
