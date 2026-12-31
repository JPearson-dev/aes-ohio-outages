import initSqlJs, { type Database } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  countyLabel,
  formatDuration,
  incidentChanges,
  incidentSpan,
  incidentTotals,
  meaningfulReports,
  naiveMs,
  nearestReport,
  queryIncidentHistory,
  reportAt,
  type IncidentHistory,
} from './incidentHistory'
import type { Moment } from './moments'

let db: Database
let history: IncidentHistory

beforeAll(async () => {
  const SQL = await initSqlJs()
  db = new SQL.Database()
  db.run(`
    CREATE TABLE item (_id INTEGER PRIMARY KEY, id INTEGER, county TEXT, indicator TEXT, _first_seen_commit INTEGER, _last_seen_commit INTEGER);
    CREATE TABLE item_version (_id INTEGER PRIMARY KEY, _item INTEGER, _commit INTEGER, lat REAL, lng REAL,
      customers_affected INTEGER, outage_time TEXT, estimate_time TEXT);
    INSERT INTO item VALUES (1, 100, 'VAN WERT', 'D', 2, 6), (2, 200, NULL, 'T', 1, 9);
    INSERT INTO item_version VALUES
      (1, 1, 2, 39.1, -84.2, 25, '2026-09-09T09:47:00', NULL),
      (2, 1, 3, 39.2, -84.2, 25, '2026-09-09T09:47:00', NULL),
      (3, 1, 4, 39.3, -84.2, 25, '2026-09-09T09:47:00', '2026-09-09T13:00:00'),
      (4, 1, 6, 39.4, -84.2, 4, '2026-09-09T09:47:00', '2026-09-09T13:00:00'),
      (5, 2, 1, 39.9, -84.2, 1, '2026-09-09T08:00:00', NULL);
  `)
  history = queryIncidentHistory(db, 100)!
})

const moments: Moment[] = Array.from({ length: 9 }, (_, i) => ({ commitId: i + 1, fetchedAt: new Date(i), chartMs: i }))

describe('queryIncidentHistory', () => {
  it('returns only the asked-for incident, in order', () => {
    expect(history).toMatchObject({ id: 100, county: 'VAN WERT', firstCommit: 2, lastCommit: 6 })
    expect(history.reports.map((report) => report.commitId)).toEqual([2, 3, 4, 6])
  })

  it('tells transmission incidents from the rest', () => {
    expect(history.likelyTransmission).toBe(false)
    expect(queryIncidentHistory(db, 200)?.likelyTransmission).toBe(true)
  })

  it('is null for an unknown incident', () => {
    expect(queryIncidentHistory(db, 999)).toBeNull()
  })
})

describe('reportAt', () => {
  it('carries the latest report forward', () => {
    expect(reportAt(history, 5)?.commitId).toBe(4)
    expect(reportAt(history, 6)?.customersAffected).toBe(4)
  })

  it('is null before and after the incident was listed', () => {
    expect(reportAt(history, 1)).toBeNull()
    expect(reportAt(history, 7)).toBeNull()
  })
})

describe('meaningfulReports', () => {
  it('drops reports where only the location changed', () => {
    expect(meaningfulReports(history.reports).map((report) => report.commitId)).toEqual([2, 4, 6])
  })
})

describe('incidentSpan', () => {
  it('finds when it was listed and first gone', () => {
    expect(incidentSpan(history, moments)).toEqual({ firstIndex: 1, lastIndex: 5, goneIndex: 6 })
  })

  it('has no end while it is in the latest data', () => {
    expect(incidentSpan(queryIncidentHistory(db, 200)!, moments)?.goneIndex).toBeNull()
  })
})

describe('formatDuration', () => {
  it.each([
    [45, '45 min'],
    [120, '2 h'],
    [516, '8 h 36 min'],
    [1440, '1 day'],
    [3060, '2 days 3 h'],
  ])('formats %i minutes', (minutes, expected) => {
    expect(formatDuration(minutes * 60_000)).toBe(expected)
  })

  it('rounds down, to match times shown to the minute', () => {
    expect(formatDuration(48.9 * 60_000)).toBe('48 min')
  })
})

describe('incidentSpan with moments that share a commit', () => {
  it('counts all of them as listed', () => {
    const shared = [1, 2, 2, 3, 4, 5, 6, 6, 7].map((commitId, i) => ({ commitId, fetchedAt: new Date(i), chartMs: i }))
    expect(incidentSpan(history, shared)).toEqual({ firstIndex: 1, lastIndex: 7, goneIndex: 8 })
  })
})

describe('nearestReport', () => {
  it('is the report in effect, or the first or last outside its life', () => {
    const at = (commitId: number) => nearestReport(history, commitId).commitId
    expect([1, 2, 5, 6, 9].map(at)).toEqual([2, 2, 4, 6, 6])
  })
})

describe('incidentTotals', () => {
  const start = naiveMs('2026-09-09T09:47:00')
  const timed = moments.map((moment, i) => ({ ...moment, chartMs: start + i * 60_000 }))

  it('has the peak, and the time from the reported start until last seen', () => {
    const span = incidentSpan(history, timed)!
    expect(incidentTotals(history, span, timed)).toEqual({ peak: 25, startMs: start, durationMs: 5 * 60_000 })
  })

  it('has no duration without a start time', () => {
    const noStart = { ...history, reports: history.reports.map((report) => ({ ...report, outageTime: null })) }
    expect(incidentTotals(noStart, incidentSpan(noStart, timed)!, timed)).toMatchObject({ startMs: null, durationMs: null })
  })
})

describe('countyLabel', () => {
  it('capitalizes each word, and is null if there is no county', () => {
    expect(countyLabel(history)).toBe('Van Wert County')
    expect(countyLabel({ ...history, county: null })).toBeNull()
  })
})

describe('an incident that left the list and came back', () => {
  // Gone at commits 4 and 5, back at 6 with a new value.
  const returning = () => ({ ...history, absences: [{ from: 4, to: 5 }] })

  it('has no report while it was gone, but keeps its latest location', () => {
    expect([3, 4, 5, 6].map((commit) => reportAt(returning(), commit)?.commitId ?? null)).toEqual([3, null, null, 6])
    expect(nearestReport(returning(), 5).commitId).toBe(4)
  })

  it('lists leaving and coming back among its changes, once each', () => {
    expect(incidentChanges(returning()).map((c) => [c.commitId, c.report?.customersAffected ?? null, c.returned])).toEqual([
      [2, 25, false],
      [4, null, false],
      [6, 4, true],
    ])
  })

  it('has just its new values if it never left', () => {
    expect(incidentChanges(history).map((c) => c.commitId)).toEqual([2, 4, 6])
  })
})

describe('an incident with pinned locations', () => {
  it('only moves, and only lists a move, when it was really relocated', () => {
    db.run('CREATE TABLE pinned_location (_item INTEGER, _commit INTEGER, lat REAL, lng REAL, relocated INTEGER)')
    db.run('INSERT INTO pinned_location VALUES (1, 2, 39.1, -84.2, 0), (1, 3, 39.2, -84.2, 1), (2, 1, 39.9, -84.2, 0)')
    const pinned = queryIncidentHistory(db, 100)!
    db.run('DROP TABLE pinned_location')
    expect(pinned.reports.map(({ commitId, lat, relocated }) => [commitId, lat, relocated])).toEqual([
      [2, 39.1, false],
      [3, 39.2, true],
      [4, 39.2, false],
      [6, 39.2, false],
    ])
    expect(incidentChanges(pinned).map((change) => change.commitId)).toEqual([2, 3, 4, 6])
  })
})
