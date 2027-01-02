import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { queryEstimateReports } from './estimates'
import { queryIncidentsAt } from './incidents'
import type { Moment } from './moments'
import { axisEnd, listedSizes, roundStep, smoothCeiling } from './steadyAxis'

const moments: Moment[] = [0, 15, 30, 45, 60].map((minute, i) => ({ commitId: i + 1, chartMs: minute * 60_000, fetchedAt: new Date(0) }))

describe('axisEnd', () => {
  it.each([
    [0, 10],
    [10, 10],
    [11, 12],
    [20, 20],
    [21, 30],
    [51, 70],
    [100, 100],
    [101, 120],
    [201, 300],
    [16_019, 20_000],
  ])('rounds %i up to %i', (value, end) => {
    expect(axisEnd(value, 10)).toBe(end)
  })

  it('goes at least as far as asked', () => {
    expect(axisEnd(3, 20)).toBe(20)
    expect(axisEnd(1, 1)).toBe(1)
  })
})

describe('roundStep', () => {
  it.each([[1, 1], [3, 5], [5, 5], [11, 20], [40, 50], [51, 100]])('rounds %i up to %i', (value, step) => {
    expect(roundStep(value)).toBe(step)
  })
})

describe('smoothCeiling', () => {
  const MINUTE = 60_000
  // An update every 15 minutes for 10 hours: quiet, with two spikes and a dip
  // between them.
  const values = Array.from({ length: 41 }, (_, i) => (i === 20 || i === 23 ? 1000 : i === 21 ? 400 : 5))
  const updates: Moment[] = values.map((_, i) => ({ commitId: i, chartMs: i * 15 * MINUTE, fetchedAt: new Date(0) }))
  const range = { start: 0, end: 600 * MINUTE }
  const curve = (easeMinutes: number) => smoothCeiling(updates, { ...range, easeMs: easeMinutes * MINUTE }, (i) => values[i], 20)
  const times = Array.from({ length: 601 }, (_, i) => i * MINUTE)

  it.each([1, 10, 40, 200])('never goes below the value in effect, easing over %i minutes', (ease) => {
    const at = curve(ease)
    for (const ms of times) expect(at(ms)).toBeGreaterThanOrEqual(Math.max(values[Math.floor(ms / (15 * MINUTE))], 20))
  })

  it('rises just before a spike and falls after it, without going past it', () => {
    const at = curve(40)
    expect(at(240 * MINUTE)).toBeCloseTo(20)
    expect(at(280 * MINUTE)).toBeGreaterThan(50)
    expect(at(300 * MINUTE)).toBeCloseTo(1000)
    expect(at(420 * MINUTE)).toBeCloseTo(20)
    expect(Math.max(...times.map(at))).toBeLessThan(1000.01)
  })

  it('moves a little at a time', () => {
    const at = curve(40)
    // From 20 to 1,000 is 50 times as much, over 40 minutes.
    for (const ms of times.slice(1)) expect(Math.abs(Math.log(at(ms) / at(ms - MINUTE)))).toBeLessThan(0.25)
  })

  it('rides over a short dip', () => {
    const at = curve(60)
    for (let minute = 300; minute <= 345; minute += 5) expect(at(minute * MINUTE)).toBeGreaterThan(900)
  })
})

describe('listedSizes', () => {
  it('has the same incidents as queryIncidentsAt at every moment', async () => {
    const SQL = await initSqlJs()
    const db = new SQL.Database()
    db.run(`
      CREATE TABLE item (_id INTEGER PRIMARY KEY, id INTEGER, _first_seen_commit INTEGER, _last_seen_commit INTEGER);
      CREATE TABLE item_version (_id INTEGER PRIMARY KEY, _item INTEGER, _commit INTEGER, lat REAL, lng REAL,
        customers_affected INTEGER, estimate_time TEXT);
      CREATE TABLE absence (_item INTEGER, _from_commit INTEGER, _to_commit INTEGER);
      INSERT INTO item VALUES (1, 100, 1, 4), (2, 200, 2, 5);
      INSERT INTO item_version (_item, _commit, customers_affected) VALUES (1, 1, 10), (1, 2, 10), (1, 3, 25), (2, 2, 7), (2, 5, 9);
      INSERT INTO absence VALUES (2, 3, 4);
    `)
    const listed = listedSizes(db, queryEstimateReports(db), moments)
    expect(listed.map(({ sizes }) => sizes)).toEqual([[10], [10, 7], [25], [25], [9]])
    expect(listed.map(({ sizes }) => sizes)).toEqual(
      moments.map(({ commitId }) => queryIncidentsAt(db, commitId).map(({ customersAffected }) => customersAffected)),
    )
    expect(listed[1]).toMatchObject({ customers: 17, largest: 10 })
  })
})
