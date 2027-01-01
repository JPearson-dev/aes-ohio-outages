import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import {
  easternWallClockMs,
  formatMoment,
  momentKeys,
  lastMomentIndexBy,
  nearestMomentIndex,
  queryMoments,
  resolveMomentKey,
  type Moment,
} from './moments'

function moment(commitId: number, chartMs: number): Moment {
  return { commitId, fetchedAt: new Date(chartMs), chartMs }
}

describe('easternWallClockMs', () => {
  // Read back with local getters - that's how Chart.js reads the naive
  // heartbeat timestamps, so these hold in any test-runner timezone.
  it('reads an instant as Eastern daylight time in summer', () => {
    const local = new Date(easternWallClockMs(new Date('2026-09-20T20:08:11Z')))
    expect([local.getFullYear(), local.getMonth(), local.getDate()]).toEqual([2026, 8, 20])
    expect([local.getHours(), local.getMinutes(), local.getSeconds()]).toEqual([16, 8, 11])
  })

  it('reads an instant as Eastern standard time in winter', () => {
    const local = new Date(easternWallClockMs(new Date('2026-01-15T17:00:00Z')))
    expect([local.getDate(), local.getHours()]).toEqual([15, 12])
  })

  it('rolls back across midnight', () => {
    const local = new Date(easternWallClockMs(new Date('2026-09-17T00:05:00Z')))
    expect([local.getDate(), local.getHours(), local.getMinutes()]).toEqual([16, 20, 5])
  })
})

describe('nearestMomentIndex', () => {
  const moments = [moment(1, 100), moment(2, 200), moment(3, 400)]

  it('picks the closest moment', () => {
    expect(nearestMomentIndex(moments, 140)).toBe(0)
    expect(nearestMomentIndex(moments, 160)).toBe(1)
    expect(nearestMomentIndex(moments, 350)).toBe(2)
  })

  it('clamps to the ends', () => {
    expect(nearestMomentIndex(moments, -5000)).toBe(0)
    expect(nearestMomentIndex(moments, 5000)).toBe(2)
  })

  it('prefers the earlier moment on an exact tie', () => {
    expect(nearestMomentIndex(moments, 300)).toBe(1)
  })

  it('handles a single moment', () => {
    expect(nearestMomentIndex([moment(1, 100)], 999)).toBe(0)
  })
})

describe('lastMomentIndexBy', () => {
  const moments = [moment(1, 100), moment(2, 200), moment(3, 400)]

  it('never picks a moment that is still to come, however close', () => {
    expect(lastMomentIndexBy(moments, 199)).toBe(0)
    expect(lastMomentIndexBy(moments, 200)).toBe(1)
    expect(lastMomentIndexBy(moments, 399)).toBe(1)
  })

  it('clamps to the ends', () => {
    expect(lastMomentIndexBy(moments, -5000)).toBe(0)
    expect(lastMomentIndexBy(moments, 5000)).toBe(2)
  })
})

describe('queryMoments', () => {
  async function dbWith(sql: string) {
    const SQL = await initSqlJs()
    const db = new SQL.Database()
    db.run(sql)
    return db
  }

  it("uses the feed's own time, not when it was fetched", async () => {
    const db = await dbWith(`
      CREATE TABLE commits (id INTEGER PRIMARY KEY, commit_at TEXT, source_at TEXT);
      INSERT INTO commits VALUES (1, '2026-09-06T21:26:29+00:00', '2026-09-06T17:20:29');
    `)
    expect(queryMoments(db)).toEqual([
      { commitId: 1, chartMs: new Date('2026-09-06T17:20:29').getTime(), fetchedAt: new Date('2026-09-06T21:26:29Z') },
    ])
  })

  it('falls back to the fetch time, in Eastern, for dbs without the source time', async () => {
    const db = await dbWith(`
      CREATE TABLE commits (id INTEGER PRIMARY KEY, commit_at TEXT);
      INSERT INTO commits VALUES (1, '2026-09-06T21:26:29+00:00');
    `)
    expect(queryMoments(db)[0].chartMs).toBe(new Date('2026-09-06T17:26:29').getTime())
  })
})

describe('formatMoment', () => {
  it("shows the feed's time with the Eastern zone abbreviation", () => {
    const summer = { commitId: 1, chartMs: new Date('2026-09-16T20:05:31').getTime(), fetchedAt: new Date('2026-09-17T00:08:00Z') }
    expect(formatMoment(summer)).toBe('Sep 16, 2026, 8:05 PM EDT')
  })

  it('tells the repeated hour in autumn apart by when it was fetched', () => {
    const chartMs = new Date('2026-11-01T01:05:31').getTime()
    expect(formatMoment({ commitId: 1, chartMs, fetchedAt: new Date('2026-11-01T05:08:00Z') })).toMatch(/1:05 AM EDT$/)
    expect(formatMoment({ commitId: 2, chartMs, fetchedAt: new Date('2026-11-01T06:08:00Z') })).toMatch(/1:05 AM EST$/)
  })
})

describe('momentKeys and resolveMomentKey', () => {
  const at = (time: string) => new Date(time).getTime()
  // The autumn hour that comes up twice.
  const times = ['2026-11-01T01:05:31', '2026-11-01T01:50:31', '2026-11-01T01:05:32', '2026-11-01T02:05:31']
  const moments = times.map((time, i) => moment(i + 1, at(time)))
  const keys = momentKeys(moments)

  it('names each moment by its time, telling repeats apart', () => {
    expect(keys).toEqual(['2026-11-01T01:05', '2026-11-01T01:50', '2026-11-01T01:05.2', '2026-11-01T02:05'])
  })

  it('finds every moment from its own key', () => {
    expect(keys.map((key) => resolveMomentKey(moments, keys, key))).toEqual([0, 1, 2, 3])
  })

  it('finds the nearest moment to a time there is none for', () => {
    expect(resolveMomentKey(moments, keys, '2026-11-01T02:00')).toBe(3)
    expect(resolveMomentKey(moments, keys, '2027-01-01T00:00')).toBe(3)
  })
})
