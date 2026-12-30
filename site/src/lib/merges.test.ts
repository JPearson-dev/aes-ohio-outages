import initSqlJs, { type Database } from 'sql.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { queryProbableMerges } from './merges'

let db: Database

beforeEach(async () => {
  const SQL = await initSqlJs()
  db = new SQL.Database()
  // 10 and 20 leave as 30 and 40 appear. 10 only matches 30; 20 matches both.
  db.run(`
    CREATE TABLE item (_id INTEGER PRIMARY KEY, id INTEGER, customers_affected INTEGER, _first_seen_commit INTEGER);
    CREATE TABLE item_version (_item INTEGER, _commit INTEGER, customers_affected INTEGER);
    CREATE TABLE probable_merge (_from_item INTEGER, _into_item INTEGER, _commit INTEGER);
    INSERT INTO item VALUES (1, 10, 5, 1), (2, 20, 8, 1), (3, 30, 2, 2), (4, 40, 60, 2);
    INSERT INTO item_version VALUES (1, 1, 5), (2, 1, 8), (3, 2, 100), (3, 3, 2), (4, 2, 60);
    INSERT INTO probable_merge VALUES (1, 3, 2), (2, 3, 2), (2, 4, 2);
  `)
})

describe('queryProbableMerges', () => {
  it('finds what an incident became, at its size when it appeared', () => {
    expect(queryProbableMerges(db, 10)).toEqual({
      into: [{ id: 30, customersAffected: 100, onlyMatch: true }],
      from: [],
    })
  })

  it('finds what an incident replaced, and which of those are less certain', () => {
    expect(queryProbableMerges(db, 30).from).toEqual([
      { id: 20, customersAffected: 8, onlyMatch: false },
      { id: 10, customersAffected: 5, onlyMatch: true },
    ])
  })

  it('returns every candidate when there are several', () => {
    expect(queryProbableMerges(db, 20).into.map(({ id, onlyMatch }) => [id, onlyMatch])).toEqual([
      [30, false],
      [40, false],
    ])
  })

  it('finds nothing in a db without the table', () => {
    db.run('DROP TABLE probable_merge')
    expect(queryProbableMerges(db, 10)).toEqual({ into: [], from: [] })
  })
})
