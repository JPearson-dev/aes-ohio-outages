import type { Database } from 'sql.js'

// Queries block the page, and a step of playback may run several, so one that
// takes this long is noticeable.
const SLOW_QUERY_MS = 30

// React runs things twice in development, so twice can be a single use.
const SLOW_RUNS = 3

// For development. Warns in the console, once for each query, about ones that
// keep being slow. Only those with parameters, such as a time or an incident,
// since they run again and again. The rest read everything once, when a page
// opens.
export function warnAboutSlowQueries(db: Database, now: () => number = () => performance.now()): Database {
  const slowRuns = new Map<string, number>()
  const exec = db.exec.bind(db)
  db.exec = (sql, params) => {
    const start = now()
    const result = exec(sql, params)
    const ms = now() - start
    if (params && ms >= SLOW_QUERY_MS) {
      const runs = (slowRuns.get(sql) ?? 0) + 1
      slowRuns.set(sql, runs)
      if (runs === SLOW_RUNS) {
        console.warn(`Slow query, ${runs} times so far: ${Math.round(ms)} ms with ${JSON.stringify(params)}. Try EXPLAIN QUERY PLAN.\n${sql}`)
      }
    }
    return result
  }
  return db
}
