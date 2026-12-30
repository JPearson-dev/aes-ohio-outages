import type { Database } from 'sql.js'

// Another incident that this one seems to have merged with.
export interface MergedIncident {
  id: number
  // When one replaced the other: the smaller one's last count, or the larger
  // one's first.
  customersAffected: number
  // Whether it's the only match. Some incidents could have merged into any of
  // several that appeared together.
  onlyMatch: boolean
}

export interface ProbableMerges {
  into: MergedIncident[]
  from: MergedIncident[]
}

// Guesses, right about 9 times in 10 (see docs/incident-links.md), so say
// "probably" and don't base any totals on them.
export function queryProbableMerges(db: Database, id: number): ProbableMerges {
  // Dbs built before the table was added (say, an old local copy) don't have it.
  const hasTable = db.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'probable_merge'").length > 0
  if (!hasTable) return { into: [], from: [] }

  const query = (sql: string): MergedIncident[] =>
    (db.exec(sql, { ':id': id })[0]?.values ?? []).map(([otherId, customers, matches]) => ({
      id: otherId as number,
      customersAffected: customers as number,
      onlyMatch: matches === 1,
    }))
  const matches = '(SELECT count(*) FROM probable_merge n WHERE n._from_item = m._from_item)'
  return {
    into: query(`
      SELECT new.id, v.customers_affected, ${matches}
      FROM probable_merge m
      JOIN item old ON old._id = m._from_item
      JOIN item new ON new._id = m._into_item
      JOIN item_version v ON v._item = new._id AND v._commit = new._first_seen_commit
      WHERE old.id = :id
      ORDER BY v.customers_affected DESC, new.id
    `),
    from: query(`
      SELECT old.id, old.customers_affected, ${matches}
      FROM probable_merge m
      JOIN item old ON old._id = m._from_item
      JOIN item new ON new._id = m._into_item
      WHERE new.id = :id
      ORDER BY old.customers_affected DESC, old.id
    `),
  }
}
