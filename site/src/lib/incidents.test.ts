import initSqlJs, { type Database } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { boundsAround, countIncidentsDuring, incidentFeatures, partitionByLocation, queryIncidentsAt, queryLeavingIds, shareOutOfView, type IncidentAt } from './incidents'
import { querySizeBuckets } from './sizeBuckets'
import { queryCustomersAffectedAt } from './sizeDistribution'

// Just the columns queryIncidentsAt reads, in the shape git-history plus
// build_history_db.py's presence pass produce (see docs/schema.md).
const SCHEMA = `
  CREATE TABLE item (
    _id INTEGER PRIMARY KEY,
    id INTEGER,
    _first_seen_commit INTEGER,
    _last_seen_commit INTEGER
  );
  CREATE TABLE item_version (
    _id INTEGER PRIMARY KEY,
    _item INTEGER,
    _commit INTEGER,
    lat REAL,
    lng REAL,
    customers_affected INTEGER
  );
`

let SQL: Awaited<ReturnType<typeof initSqlJs>>

beforeAll(async () => {
  SQL = await initSqlJs()
})

function makeDb(): Database {
  const db = new SQL.Database()
  db.run(SCHEMA)
  // Incident 100: seen commits 1-5, grew from 10 to 40 customers at commit
  // 3, and moved at commit 4.
  db.run('INSERT INTO item VALUES (1, 100, 1, 5)')
  db.run('INSERT INTO item_version VALUES (1, 1, 1, 39.75, -84.19, 10)')
  db.run('INSERT INTO item_version VALUES (2, 1, 3, 39.75, -84.19, 40)')
  db.run('INSERT INTO item_version VALUES (3, 1, 4, 39.76, -84.20, 40)')
  // Incident 200: seen commits 2-2 only.
  db.run('INSERT INTO item VALUES (2, 200, 2, 2)')
  db.run('INSERT INTO item_version VALUES (4, 2, 2, 39.90, -84.00, 3)')
  // Incident 300: first seen at commit 4.
  db.run('INSERT INTO item VALUES (3, 300, 4, 6)')
  db.run('INSERT INTO item_version VALUES (5, 3, 4, 40.10, -84.50, 1200)')
  return db
}

describe('queryIncidentsAt', () => {
  it('keeps an incident where it is pinned, if the db says where', () => {
    const db = makeDb()
    db.run('CREATE TABLE pinned_location (_item INTEGER, _commit INTEGER, lat REAL, lng REAL, relocated INTEGER)')
    db.run('INSERT INTO pinned_location VALUES (1, 1, 39.75, -84.19, 0), (1, 5, 39.9, -84.3, 1), (3, 4, 40.1, -84.5, 0)')
    const at = (commit: number) => queryIncidentsAt(db, commit).find(({ id }) => id === 100)
    // Reported at 39.76 from commit 4, but that's a routine shift.
    expect(at(4)).toEqual({ id: 100, lat: 39.75, lng: -84.19, customersAffected: 40 })
    expect(at(5)).toMatchObject({ lat: 39.9, lng: -84.3 })
  })

  it('returns only incidents active at the commit', () => {
    const db = makeDb()
    expect(queryIncidentsAt(db, 1).map((i) => i.id)).toEqual([100])
    expect(queryIncidentsAt(db, 2).map((i) => i.id)).toEqual([100, 200])
    expect(queryIncidentsAt(db, 3).map((i) => i.id)).toEqual([100])
    expect(queryIncidentsAt(db, 4).map((i) => i.id)).toEqual([100, 300])
    expect(queryIncidentsAt(db, 6).map((i) => i.id)).toEqual([300])
    expect(queryIncidentsAt(db, 7)).toEqual([])
  })

  it('carries an earlier version forward through commits that added no new version', () => {
    // Commit 2 added no version row for incident 100, so its commit-1 state applies.
    expect(queryIncidentsAt(makeDb(), 2)[0]).toEqual({ id: 100, lat: 39.75, lng: -84.19, customersAffected: 10 })
  })

  it('uses the version as of the commit, not a later one', () => {
    const db = makeDb()
    expect(queryIncidentsAt(db, 3)[0]).toEqual({ id: 100, lat: 39.75, lng: -84.19, customersAffected: 40 })
    // Moved at commit 4: drawn where it was then, not where it ended up.
    expect(queryIncidentsAt(db, 4)[0]).toEqual({ id: 100, lat: 39.76, lng: -84.2, customersAffected: 40 })
  })

  it('agrees with queryCustomersAffectedAt, which reads through it', () => {
    const db = makeDb()
    for (const commit of [1, 2, 3, 4, 5, 6, 7]) {
      expect(queryCustomersAffectedAt(db, commit)).toEqual(queryIncidentsAt(db, commit).map((i) => i.customersAffected))
    }
  })
})

describe('incidents that leave the list and come back', () => {
  it('are left out while they were gone, in every query', () => {
    const db = makeDb()
    db.run('CREATE TABLE absence (_item INTEGER, _from_commit INTEGER, _to_commit INTEGER)')
    db.run('INSERT INTO absence VALUES (1, 2, 3)')
    expect([1, 2, 3, 4].map((commit) => queryIncidentsAt(db, commit).map((i) => i.id))).toEqual([
      [100],
      [200],
      [],
      [100, 300],
    ])
    db.run('CREATE TABLE commits (id INTEGER, commit_at TEXT)')
    for (const id of [1, 2, 3, 4, 5, 6]) db.run('INSERT INTO commits VALUES (?, ?)', [id, `2026-09-06T0${id}:00:00Z`])
    const totals = querySizeBuckets(db).map(({ counts }) => Object.values(counts).reduce((a, b) => a + b))
    expect(totals).toEqual([1, 1, 0, 2, 2, 1])

    // An update that changed nothing gets a row too.
    db.run('CREATE TABLE feed_update (id INTEGER, _commit INTEGER, source_at TEXT, commit_at TEXT)')
    for (const [id, commit] of [2, 3, 3, 4].entries()) {
      db.run('INSERT INTO feed_update VALUES (?, ?, ?, ?)', [id, commit, `2026-09-06T0${id}:00:00`, `2026-09-06T0${id}:03:00Z`])
    }
    expect(querySizeBuckets(db).map(({ counts }) => Object.values(counts).reduce((a, b) => a + b))).toEqual([1, 0, 0, 2])
  })
})

describe('queryLeavingIds', () => {
  it('has those listed now but gone by the later commit, for good or not', () => {
    const db = makeDb()
    expect([...queryLeavingIds(db, 2, 3)]).toEqual([200])
    expect([...queryLeavingIds(db, 4, 5)]).toEqual([])
    expect([...queryLeavingIds(db, 4, 6)]).toEqual([100])
    db.run('CREATE TABLE absence (_item INTEGER, _from_commit INTEGER, _to_commit INTEGER)')
    db.run('INSERT INTO absence VALUES (1, 3, 3)')
    expect([...queryLeavingIds(db, 1, 3)]).toEqual([100])
  })
})

describe('countIncidentsDuring', () => {
  it('counts any active at some point in the span, once each', () => {
    const db = makeDb()
    expect(countIncidentsDuring(db, 1, 6)).toBe(3)
    expect(countIncidentsDuring(db, 3, 3)).toBe(1)
    expect(countIncidentsDuring(db, 5, 6)).toBe(2)
  })
})

describe('partitionByLocation', () => {
  const box = { west: -86.5, south: 37.5, east: -80, north: 42.5 }
  const dayton: IncidentAt = { id: 1, lat: 39.76, lng: -84.19, customersAffected: 5 }
  // Near (0, 0), as in the real feed when there's no location. Made-up values.
  const nearNullIsland: IncidentAt = { id: 2, lat: 0.001, lng: 0.002, customersAffected: 4 }
  const swapped: IncidentAt = { id: 3, lat: -84.19, lng: 39.76, customersAffected: 1 }

  it('keeps incidents inside the box and sets aside the rest, without dropping any', () => {
    expect(partitionByLocation([dayton, nearNullIsland, swapped], box)).toEqual({
      located: [dayton],
      unlocated: [nearNullIsland, swapped],
    })
  })

  it('treats the box edges as inside', () => {
    const corner: IncidentAt = { id: 4, lat: 37.5, lng: -80, customersAffected: 1 }
    expect(partitionByLocation([corner], box).located).toEqual([corner])
  })
})

describe('shareOutOfView', () => {
  const at = (id: number, customersAffected: number): IncidentAt => ({ id, lat: 39, lng: -84, customersAffected })

  it('goes by incidents or customers, whichever is larger', () => {
    const incidents = [at(1, 10), at(2, 10), at(3, 10), at(4, 70)]
    expect(shareOutOfView(incidents, ({ id }) => id !== 4)).toBe(0.7)
    expect(shareOutOfView(incidents, ({ id }) => id !== 1)).toBe(0.25)
  })

  it('is zero when everything is in view, or there is nothing', () => {
    expect(shareOutOfView([at(1, 10)], () => true)).toBe(0)
    expect(shareOutOfView([], () => false)).toBe(0)
  })
})

describe('incidentFeatures', () => {
  it('emits GeoJSON points in [lng, lat] order with id and customer count', () => {
    expect(incidentFeatures([{ id: 7, lat: 39.76, lng: -84.19, customersAffected: 12 }])).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-84.19, 39.76] },
          properties: { id: 7, customers: 12, leaving: false },
        },
      ],
    })
  })
})

describe('boundsAround', () => {
  it('has every incident, with a margin that grows with their spread', () => {
    const [[west, south], [east, north]] = boundsAround([
      { lat: 39.6, lng: -84.3 },
      { lat: 40.6, lng: -84.1 },
      { lat: 40.0, lng: -84.2 },
    ])!
    expect(south).toBeCloseTo(39.4)
    expect(north).toBeCloseTo(40.8)
    expect(west).toBeCloseTo(-84.34)
    expect(east).toBeCloseTo(-84.06)
  })

  it('is null without incidents', () => {
    expect(boundsAround([])).toBeNull()
  })
})
