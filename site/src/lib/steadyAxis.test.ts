import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { queryEstimateReports } from './estimates'
import { queryIncidentsAt } from './incidents'
import type { Moment } from './moments'
import { axisEnd, highestIn, listedSizes, momentsAround } from './steadyAxis'

const moments: Moment[] = [0, 15, 30, 45, 60].map((minute, i) => ({ commitId: i + 1, chartMs: minute * 60_000, fetchedAt: new Date(0) }))

describe('axisEnd', () => {
  it.each([
    [0, 10],
    [10, 10],
    [11, 20],
    [20, 20],
    [21, 50],
    [51, 100],
    [100, 100],
    [101, 200],
    [16_019, 20_000],
  ])('rounds %i up to %i', (value, end) => {
    expect(axisEnd(value, 10)).toBe(end)
  })

  it('goes at least as far as asked', () => {
    expect(axisEnd(3, 20)).toBe(20)
    expect(axisEnd(1, 1)).toBe(1)
  })
})

describe('momentsAround', () => {
  it('is just the one without a hold', () => {
    expect(momentsAround(moments, 2, 0)).toEqual({ from: 2, to: 2 })
  })

  it('reaches both ways, as far as the data goes', () => {
    expect(momentsAround(moments, 2, 15 * 60_000)).toEqual({ from: 1, to: 3 })
    expect(momentsAround(moments, 0, 30 * 60_000)).toEqual({ from: 0, to: 2 })
    expect(momentsAround(moments, 4, 30 * 60_000)).toEqual({ from: 2, to: 4 })
  })

  it('sees a spike coming, and rides over a dip', () => {
    const values = [5, 400, 3, 300, 2]
    const around = (index: number) => highestIn(momentsAround(moments, index, 15 * 60_000), (i) => values[i])
    expect([0, 1, 2, 3, 4].map(around)).toEqual([400, 400, 400, 300, 300])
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
