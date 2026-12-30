import type { Database } from 'sql.js'

// Whether the db records when incidents left AES's list and came back. Ones
// built before that was added (say, an old local copy) don't, and show those
// incidents as listed throughout.
export function hasAbsences(db: Database): boolean {
  return db.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'absence'").length > 0
}
