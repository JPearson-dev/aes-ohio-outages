import type { Database } from 'sql.js'

// Whether the db says where to show each incident without the small shifts AES
// makes to every location (see quirk #9 in docs/schema.md). Dbs built before
// that was added (say, an old local copy) don't, and incidents wander a little.
export function hasPinnedLocations(db: Database): boolean {
  return db.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'pinned_location'").length > 0
}
