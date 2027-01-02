import initSqlJs, { type Database } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  changesBetween,
  estimateOutlook,
  findChanges,
  queryEstimateReports,
  queryEstimatesAt,
  type EstimatedIncident,
} from './estimates'
import { queryIncidentsAt } from './incidents'
import type { Moment } from './moments'

const at = (time: string) => new Date(`2026-09-20T${time}`).getTime()
const moment = (commitId: number, chartMs: number): Moment => ({ commitId, chartMs, fetchedAt: new Date(0) })
// An update an hour, on the hour: commit 1 at 1:00, and so on.
const moments = [1, 2, 3, 4, 5].map((hour) => moment(hour, at(`0${hour}:00`)))

const incident = (customersAffected: number, estimate: string | null, lastCommit: number, later: [number, number][] = []): EstimatedIncident => ({
  customersAffected,
  estimateMs: estimate === null ? null : at(estimate),
  lastCommit,
  laterReports: later.map(([commitId, customers]) => ({ commitId, customersAffected: customers, estimateMs: null })),
})
const pointAt = (incidents: EstimatedIncident[], time: string, selectedIndex = 0) =>
  estimateOutlook(incidents, moments, selectedIndex).points.find(({ ms }) => ms === at(time))

describe('estimateOutlook', () => {
  it('drops each incident off the expected line at its estimate', () => {
    const incidents = [incident(10, '02:30', 5), incident(5, '03:00', 5)]
    expect(pointAt(incidents, '01:00')?.expected).toEqual({ incidents: 2, customers: 15 })
    expect(pointAt(incidents, '02:30')?.expected).toEqual({ incidents: 1, customers: 5 })
    expect(pointAt(incidents, '03:00')?.expected).toEqual({ incidents: 0, customers: 0 })
  })

  it('never drops those with no estimate, or one that had already passed', () => {
    const outlook = estimateOutlook([incident(10, null, 2), incident(5, '00:30', 2), incident(3, '01:00', 2)], moments, 0)
    expect(outlook.total.customers).toBe(18)
    expect(outlook.noEstimate).toEqual({ incidents: 1, customers: 10 })
    expect(outlook.alreadyPassed).toEqual({ incidents: 2, customers: 8 })
    expect(outlook.points.every(({ expected }) => expected.customers === 18)).toBe(true)
    // Already passed isn't the same as passing later.
    expect(outlook.points[1].later?.late.incidents).toBe(0)
  })

  it('follows the same incidents until they leave, with their customers as of then', () => {
    const incidents = [incident(10, null, 2), incident(100, null, 5, [[3, 40], [4, 60]])]
    const remaining = (time: string) => pointAt(incidents, time)?.later?.remaining
    expect(remaining('01:00')).toEqual({ incidents: 2, customers: 110 })
    expect(remaining('02:00')).toEqual({ incidents: 2, customers: 110 })
    expect(remaining('03:00')).toEqual({ incidents: 1, customers: 40 })
    expect(remaining('04:00')).toEqual({ incidents: 1, customers: 60 })
  })

  it('counts late incidents even when others ending early hide them', () => {
    const incidents = [incident(10, '02:30', 5, [[3, 12]]), incident(10, '09:00', 2)]
    const point = pointAt(incidents, '03:00')
    expect(point?.expected.customers).toBe(10)
    expect(point?.later).toEqual({ updateMs: at('03:00'), remaining: { incidents: 1, customers: 12 }, late: { incidents: 1, customers: 12 } })
  })

  it('knows nothing past the end of the data, or at the latest moment', () => {
    const incidents = [incident(10, null, 5)]
    expect(pointAt(incidents, '05:00')?.later).not.toBeNull()
    expect(pointAt(incidents, '05:15')?.later).toBeNull()
    expect(estimateOutlook(incidents, moments, 4).points.every(({ later }) => later === null)).toBe(true)
  })

  it('has points between updates that are far apart, from the one before', () => {
    const incidents = [incident(10, null, 2), incident(5, null, 5)]
    expect(pointAt(incidents, '02:45')?.later).toMatchObject({ updateMs: at('02:00'), remaining: { customers: 15 } })
  })

  it('goes right to the end when there is data past it', () => {
    const long = [moments[0], moment(2, at('12:50')), moment(3, at('13:10'))]
    const { points, endMs } = estimateOutlook([incident(10, null, 3)], long, 0)
    expect(points[points.length - 1]).toMatchObject({ ms: endMs, later: { remaining: { customers: 10 } } })
  })

  it('covers 12 hours, or 24 if an estimate is past that', () => {
    const hours = (incidents: EstimatedIncident[]) => (estimateOutlook(incidents, moments, 0).endMs - at('01:00')) / 3_600_000
    expect(hours([])).toBe(12)
    expect(hours([incident(1, '13:00', 1)])).toBe(12)
    expect(hours([incident(1, '13:30', 1)])).toBe(24)
  })

  it('stays in order when the feed steps backward', () => {
    const repeated = [1, 2, 1.6, 3].map((hour, i) => moment(i + 1, at('00:00') + hour * 3_600_000))
    const times = estimateOutlook([incident(1, '02:30', 4)], repeated, 0).points.map(({ ms }) => ms)
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
    expect(times).not.toContain(repeated[2].chartMs)
  })
})

describe('with a database', () => {
  let db: Database

  beforeAll(async () => {
    const SQL = await initSqlJs()
    db = new SQL.Database()
    db.run(`
      CREATE TABLE item (_id INTEGER PRIMARY KEY, id INTEGER, _first_seen_commit INTEGER, _last_seen_commit INTEGER);
      CREATE TABLE item_version (_id INTEGER PRIMARY KEY, _item INTEGER, _commit INTEGER, lat REAL, lng REAL,
        customers_affected INTEGER, estimate_time TEXT);
      INSERT INTO item VALUES (1, 100, 1, 4), (2, 200, 1, 2), (3, 300, 3, 5);
      INSERT INTO item_version (_item, _commit, customers_affected, estimate_time) VALUES
        (1, 1, 10, NULL), (1, 2, 10, '2026-09-20T05:00:00'), (1, 3, 8, '2026-09-20T07:00:00'),
        (2, 1, 5, '2026-09-20T02:00:00'), (3, 3, 50, NULL);
    `)
  })

  it("reads each incident's estimate as of the moment, and its reports after", () => {
    expect(queryEstimatesAt(db, queryEstimateReports(db), 2)).toEqual([
      { customersAffected: 10, estimateMs: at('05:00'), lastCommit: 4, laterReports: [{ commitId: 3, customersAffected: 8, estimateMs: at('07:00') }] },
      { customersAffected: 5, estimateMs: at('02:00'), lastCommit: 2, laterReports: [] },
    ])
  })

  it('counts what changed at each moment', () => {
    db.run(`
      DELETE FROM item;
      DELETE FROM item_version;
      CREATE TABLE absence (_item INTEGER, _from_commit INTEGER, _to_commit INTEGER);
      INSERT INTO item VALUES (1, 100, 1, 5), (2, 200, 1, 2), (3, 300, 3, 5), (4, 400, 1, 5);
      INSERT INTO item_version (_item, _commit, customers_affected, estimate_time) VALUES
        (1, 1, 10, NULL), (1, 2, 30, '2026-09-20T05:00:00'), (1, 3, 25, '2026-09-20T07:00:00'),
        (1, 4, 25, '2026-09-20T06:00:00'), (1, 5, 25, NULL),
        (2, 1, 5, NULL),
        (3, 3, 50, '2026-09-20T05:00:00'),
        (4, 1, 7, NULL), (4, 4, 9, '2026-09-20T05:00:00');
      INSERT INTO absence VALUES (4, 2, 3);
    `)
    // Two moments share commit 2; it only changed at the first.
    const shared = [moments[0], moments[1], moment(2, at('02:15')), ...moments.slice(2)]
    const changes = findChanges(db, queryEstimateReports(db), shared)
    const changesAt = (index: number) =>
      Object.fromEntries(
        Object.entries(changesBetween(changes, index - 1, index))
          .filter(([, { incidents }]) => incidents > 0)
          .map(([kind, { incidents, customers }]) => [kind, [incidents, customers]]),
      )
    expect(changesAt(0)).toEqual({})
    expect(changesAt(1)).toEqual({ grew: [1, 20], added: [1, 30], gone: [1, 7] })
    expect(changesAt(2)).toEqual({})
    expect(changesAt(3)).toEqual({ new: [1, 50], gone: [1, 5], shrank: [1, 5], later: [1, 25] })
    // Came back with an estimate, which isn't a change to one.
    expect(changesAt(4)).toEqual({ new: [1, 9], earlier: [1, 25] })
    expect(changesAt(5)).toEqual({ removed: [1, 25] })

    // Incident changes add up to the change in the total.
    const total = (commitId: number) => queryIncidentsAt(db, commitId).reduce((sum, { customersAffected }) => sum + customersAffected, 0)
    const all = changesBetween(changes, 0, 5)
    expect(all.new.customers - all.gone.customers + all.grew.customers - all.shrank.customers).toBe(total(5) - total(1))
  })
})
