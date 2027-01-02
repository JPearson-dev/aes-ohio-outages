import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { warnAboutSlowQueries } from './slowQueries'

const QUERY = 'SELECT :id'

let SQL: SqlJsStatic
beforeAll(async () => {
  SQL = await initSqlJs()
})

const warn = vi.spyOn(console, 'warn')
beforeEach(() => {
  warn.mockReset()
})
afterAll(() => {
  warn.mockRestore()
})

// A database where every query takes this long.
function databaseTaking(ms: number) {
  let time = 0
  return warnAboutSlowQueries(new SQL.Database(), () => (time += ms))
}

it('warns once about a query that keeps being slow, even for the same parameters', () => {
  const db = databaseTaking(100)
  db.exec(QUERY, { ':id': 1 })
  db.exec(QUERY, { ':id': 1 })
  expect(warn).not.toHaveBeenCalled()
  db.exec(QUERY, { ':id': 1 })
  db.exec(QUERY, { ':id': 2 })
  expect(warn).toHaveBeenCalledOnce()
  expect(warn.mock.calls[0][0]).toContain(QUERY)
})

it('ignores queries without parameters', () => {
  const db = databaseTaking(100)
  for (let i = 0; i < 5; i++) db.exec('SELECT 1')
  expect(warn).not.toHaveBeenCalled()
})

it('ignores fast queries, and returns their results', () => {
  const db = databaseTaking(5)
  expect(db.exec(QUERY, { ':id': 1 })[0].values).toEqual([[1]])
  expect(db.exec(QUERY, { ':id': 2 })[0].values).toEqual([[2]])
  db.exec(QUERY, { ':id': 3 })
  expect(warn).not.toHaveBeenCalled()
})
