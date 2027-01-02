import type { Database } from 'sql.js'

// Whether the db records when incidents left AES's list and came back. Ones
// built before that was added (say, an old local copy) don't, and show those
// incidents as listed throughout.
export function hasAbsences(db: Database): boolean {
  return db.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'absence'").length > 0
}

// When each incident was missing, as inclusive ranges of commits, by ID.
export function queryAbsences(db: Database): Map<number, { from: number; to: number }[]> {
  const absences = new Map<number, { from: number; to: number }[]>()
  if (!hasAbsences(db)) return absences
  const result = db.exec('SELECT i.id, a._from_commit, a._to_commit FROM absence a JOIN item i ON i._id = a._item')[0]
  for (const [id, from, to] of result?.values ?? []) {
    absences.set(id as number, [...(absences.get(id as number) ?? []), { from: from as number, to: to as number }])
  }
  return absences
}
