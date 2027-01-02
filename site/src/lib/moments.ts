import type { Database } from 'sql.js'

// A moment the history db can show: one update from AES Ohio, normally every 15
// minutes.
export interface Moment {
  // The commit with the incidents as of then. Moments share one if nothing
  // changed between them, mostly while there are no incidents.
  commitId: number
  // When AES Ohio says this data is from, as an x value on the charts: the
  // feed's naive Eastern wall-clock time read as the viewer's local time, the
  // same way Chart.js reads the heartbeat's timestamps.
  chartMs: number
  // When we fetched it, usually about 3 minutes later. Only for telling EDT
  // from EST, which chartMs can't; show chartMs instead.
  fetchedAt: Date
}

export function queryMoments(db: Database): Moment[] {
  const hasTable = db.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'feed_update'").length > 0
  if (hasTable) {
    const updates = db.exec('SELECT _commit, commit_at, source_at FROM feed_update ORDER BY id')[0]
    return (updates?.values ?? []).map(([commitId, commitAt, sourceAt]) => ({
      commitId: commitId as number,
      chartMs: new Date(sourceAt as string).getTime(),
      fetchedAt: new Date(commitAt as string),
    }))
  }
  // Dbs built before that table was added (say, an old local copy) only have
  // the updates that changed something, and maybe only when we fetched them.
  const hasSourceTime = db.exec("SELECT 1 FROM pragma_table_info('commits') WHERE name = 'source_at'").length > 0
  const result = db.exec(`SELECT id, commit_at, ${hasSourceTime ? 'source_at' : 'NULL'} FROM commits ORDER BY id`)[0]
  return (result?.values ?? []).map(([id, commitAt, sourceAt]) => {
    const fetchedAt = new Date(commitAt as string)
    const chartMs = sourceAt ? new Date(sourceAt as string).getTime() : easternWallClockMs(fetchedAt)
    return { commitId: id as number, chartMs, fetchedAt }
  })
}

const EASTERN_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
})

// A real instant as a chart x value: its Eastern wall-clock reading, parsed as
// the viewer's local time, whatever their timezone. So 20:08 UTC lands at
// "16:08" on the chart, next to the feed's own 16:05.
export function easternWallClockMs(instant: Date): number {
  const parts = Object.fromEntries(EASTERN_PARTS.formatToParts(instant).map((p) => [p.type, Number(p.value)]))
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second).getTime()
}

// Index of the moment whose chartMs is closest to chartMs. Moments are in
// commit order, which is chronological, so this is a binary search for the
// first one at or after chartMs, then a check of its neighbor before it.
export function nearestMomentIndex(moments: Moment[], chartMs: number): number {
  let lo = 0
  let hi = moments.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (moments[mid].chartMs < chartMs) lo = mid + 1
    else hi = mid
  }
  if (lo > 0 && chartMs - moments[lo - 1].chartMs <= moments[lo].chartMs - chartMs) return lo - 1
  return lo
}

// Index of the last moment at or before chartMs, or the first if none is.
export function lastMomentIndexBy(moments: Moment[], chartMs: number): number {
  let lo = 0
  let hi = moments.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (moments[mid].chartMs <= chartMs) lo = mid
    else hi = mid - 1
  }
  return lo
}

// Index of the first moment with at least this commit, or the number of
// moments if there's none.
export function firstMomentFrom(moments: Moment[], commitId: number): number {
  let lo = 0
  let hi = moments.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (moments[mid].commitId < commitId) lo = mid + 1
    else hi = mid
  }
  return lo
}

// The props for anything that shows and changes the page's selected moment.
export interface MomentSelection {
  moments: Moment[]
  // Index into moments of the selected moment.
  selectedIndex: number
  onSelectIndex: (index: number) => void
}

// A chart x value as e.g. "2026-09-06T18:35", for links and date inputs.
export function formatMinute(chartMs: number): string {
  const date = new Date(chartMs)
  const pad = (value: number) => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// A stable name for each moment, for links: its Eastern time to the minute,
// e.g. "2026-09-06T18:35". Where a time comes up again (the hour repeated each
// autumn, or the feed stepping backward), later ones get ".2" and so on.
// Without that, stepping forward onto a repeat would jump back to the first.
export function momentKeys(moments: Moment[]): string[] {
  const seen = new Map<string, number>()
  return moments.map(({ chartMs }) => {
    const minute = formatMinute(chartMs)
    const count = (seen.get(minute) ?? 0) + 1
    seen.set(minute, count)
    return count === 1 ? minute : `${minute}.${count}`
  })
}

// Index of the moment with a key, or the nearest in time if there's none (a
// time typed by hand, or a rebuilt db).
export function resolveMomentKey(moments: Moment[], keys: string[], key: string): number {
  const exact = keys.indexOf(key)
  return exact !== -1 ? exact : nearestMomentIndex(moments, new Date(key.split('.')[0]).getTime())
}

const DISPLAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const EASTERN_ZONE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })

// e.g. "Sep 20, 2026, 4:05 PM EDT" - always Eastern, matching the charts'
// axes, rather than the viewer's local time.
export function formatMoment({ chartMs, fetchedAt }: Moment): string {
  const zone = EASTERN_ZONE.formatToParts(fetchedAt).find((part) => part.type === 'timeZoneName')?.value ?? 'ET'
  return `${DISPLAY.format(chartMs)} ${zone}`
}
