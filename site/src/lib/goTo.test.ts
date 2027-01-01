import initSqlJs, { type Database } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { findIncident, parseIncidentId, parsePastedTime } from './goTo'
import { formatMinute, formatMoment, type Moment } from './moments'

const at = (time: string) => new Date(time).getTime()

describe('parsePastedTime', () => {
  const near = at('2026-12-20T12:00')
  const parse = (text: string, nearMs = near) => {
    const ms = parsePastedTime(text, nearMs)
    return ms === null ? null : formatMinute(ms)
  }

  it.each([
    ['Sep 20, 2026, 4:05 PM EDT', '2026-09-20T16:05'],
    ['Sep 20, 2026, 4:05\u202fPM', '2026-09-20T16:05'],
    ['September 20, 2026 at 12:05 am', '2026-09-20T00:05'],
    ['Sep 20, 2026, 12:05 PM', '2026-09-20T12:05'],
    ['Nearest update: Sep 20, 4:05 PM', '2026-09-20T16:05'],
    ['2026-09-20T16:05', '2026-09-20T16:05'],
    ['2026-09-20 16:05:31', '2026-09-20T16:05'],
    ['https://example.com/x/#/explore?t=2026-09-20T16:05&from=2026-09-13T16:05&to=2026-09-27T16:05', '2026-09-20T16:05'],
    ['https://example.com/#/explore?from=2026-09-13T16:05&t=2026-09-20T16%3A05.2', '2026-09-20T16:05'],
  ])('reads %s', (text, expected) => {
    expect(parse(text)).toBe(expected)
  })

  it('reads back what the site shows', () => {
    const moment = { commitId: 1, chartMs: at('2026-09-20T16:05'), fetchedAt: new Date('2026-09-20T20:08:00Z') }
    expect(parse(formatMoment(moment))).toBe('2026-09-20T16:05')
  })

  it('converts ISO times that give another zone', () => {
    expect(parse('2026-09-20T20:05:31Z')).toBe('2026-09-20T16:05')
    expect(parse('2026-09-20T13:05:31-07:00')).toBe('2026-09-20T16:05')
  })

  it('picks the closest year when there is none', () => {
    expect(parse('Dec 30, 4:05 PM', at('2027-01-05T00:00'))).toBe('2026-12-30T16:05')
    expect(parse('Jan 2, 4:05 PM')).toBe('2027-01-02T16:05')
  })

  it.each([
    '',
    'hello',
    '1806185',
    'Sep 20, 2026',
    'Feb 30, 2026, 4:05 PM',
    '2026-13-01T10:00',
    'Sep 20, 2026, 13:05 PM',
    'Sep 20, 2026, 4:05 PM PDT',
    // A link to the latest: its range isn't its time.
    'https://example.com/#/explore?from=2026-09-13T16:05&to=2026-09-27T16:05',
  ])('is null for "%s"', (text) => {
    expect(parse(text)).toBeNull()
  })
})

describe('parseIncidentId', () => {
  it('takes an ID with or without words around it', () => {
    expect(parseIncidentId(' 1806185 ')).toBe(1806185)
    expect(parseIncidentId('Incident 1806185')).toBe(1806185)
  })

  it('is null without exactly one number', () => {
    expect(parseIncidentId('')).toBeNull()
    expect(parseIncidentId('abc')).toBeNull()
    expect(parseIncidentId('18 06')).toBeNull()
  })
})

describe('findIncident', () => {
  let db: Database
  const moments: Moment[] = ['20T14:10', '20T14:25', '20T14:40', '21T09:00', '21T09:15'].map((time, i) => ({
    commitId: i + 1,
    chartMs: at(`2026-09-${time}`),
    fetchedAt: new Date(i),
  }))

  beforeAll(async () => {
    const SQL = await initSqlJs()
    db = new SQL.Database()
    db.run(`
      CREATE TABLE item (_id INTEGER PRIMARY KEY, id INTEGER, county TEXT, indicator TEXT, _first_seen_commit INTEGER, _last_seen_commit INTEGER);
      CREATE TABLE item_version (_id INTEGER PRIMARY KEY, _item INTEGER, _commit INTEGER, lat REAL, lng REAL,
        customers_affected INTEGER, outage_time TEXT, estimate_time TEXT);
      INSERT INTO item VALUES (1, 100, 'MONTGOMERY', 'D', 2, 3), (2, 200, NULL, 'D', 2, 4), (3, 300, NULL, 'D', 3, 5), (4, 400, NULL, 'D', 1, 1);
      INSERT INTO item_version SELECT _id, _id, _first_seen_commit, 39.1, -84.2, 5, NULL, NULL FROM item;
    `)
  })

  it('says when and where it was listed', () => {
    expect(findIncident(db, 100, moments, 0)?.summary).toBe('Sep 20, 2:25 PM to 2:40 PM, Montgomery County')
    expect(findIncident(db, 200, moments, 0)?.summary).toBe('Sep 20, 2:25 PM to Sep 21, 9:00 AM')
    expect(findIncident(db, 300, moments, 0)?.summary).toBe('Since Sep 20, 2:40 PM')
    expect(findIncident(db, 400, moments, 0)?.summary).toBe('Sep 20, 2:10 PM')
  })

  it('stays at the selected moment if it was listed then, or else goes to its first', () => {
    expect(findIncident(db, 100, moments, 2)?.index).toBe(2)
    expect(findIncident(db, 100, moments, 0)?.index).toBe(1)
    expect(findIncident(db, 100, moments, 4)?.index).toBe(1)
  })

  it('is null for an unknown ID', () => {
    expect(findIncident(db, 999, moments, 0)).toBeNull()
  })
})
