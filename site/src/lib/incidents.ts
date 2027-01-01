import type { FeatureCollection, Point } from 'geojson'
import type { Database } from 'sql.js'
import { hasAbsences } from './absences'
import { hasPinnedLocations } from './pinnedLocations'

// One incident as it stood at a given commit.
export interface IncidentAt {
  id: number
  lat: number
  lng: number
  customersAffected: number
}

// Every incident active at a given commit, with its values as they stood
// then. "Active" means _first_seen_commit and _last_seen_commit straddle the
// commit, and it wasn't missing from the list then (see the absence table in
// docs/schema.md). "As they stood" means the item_version row with the greatest
// _commit not after that commit - its most recent recorded snapshot as of
// then, whether or not that commit itself introduced a new version row.
//
// Locations are the exception: AES shifts them on most updates, so they stay
// where they were first reported until the incident is really relocated.
//
// This is the one definition of "what was active at commit C" - the size
// distribution chart and the map both read through it, so they can't
// disagree about which incidents existed at a moment.
export function queryIncidentsAt(db: Database, commitId: number): IncidentAt[] {
  const pinned = hasPinnedLocations(db)
  const result = db.exec(
    `
    SELECT i.id, ${pinned ? 'p.lat, p.lng' : 'v.lat, v.lng'}, v.customers_affected
    FROM item i
    -- Looked up per active incident, using the index on _item, rather than by
    -- ranking every version in the db: this runs on each step of a scrub bar.
    JOIN item_version v ON v._id = (
      SELECT _id FROM item_version
      WHERE _item = i._id AND _commit <= :commit
      ORDER BY _commit DESC
      LIMIT 1
    )
    ${
      pinned
        ? `JOIN pinned_location p ON p._item = i._id AND p._commit = (
      SELECT max(_commit) FROM pinned_location WHERE _item = i._id AND _commit <= :commit
    )`
        : ''
    }
    WHERE i._first_seen_commit <= :commit
      AND i._last_seen_commit >= :commit
      ${
        hasAbsences(db)
          ? 'AND NOT EXISTS (SELECT 1 FROM absence a WHERE a._item = i._id AND :commit BETWEEN a._from_commit AND a._to_commit)'
          : ''
      }
    ORDER BY i.id
  `,
    { ':commit': commitId },
  )[0]

  return (result?.values ?? []).map(([id, lat, lng, customers]) => ({
    id: id as number,
    lat: lat as number,
    lng: lng as number,
    customersAffected: customers as number,
  }))
}

// Which of the incidents active at a commit will be gone from the list at some
// point by a later one. Those still there at the end of the data never count.
export function queryLeavingIds(db: Database, commitId: number, byCommit: number): Set<number> {
  const absences = hasAbsences(db)
    ? 'OR EXISTS (SELECT 1 FROM absence a WHERE a._item = i._id AND a._from_commit > :commit AND a._from_commit <= :by)'
    : ''
  const result = db.exec(
    `
    SELECT i.id
    FROM item i
    WHERE i._first_seen_commit <= :commit
      AND i._last_seen_commit >= :commit
      AND (i._last_seen_commit < :by ${absences})
  `,
    { ':commit': commitId, ':by': byCommit },
  )[0]
  return new Set((result?.values ?? []).map(([id]) => id as number))
}

// How many incidents were active at some point from one commit to another,
// inclusive.
export function countIncidentsDuring(db: Database, fromCommit: number, toCommit: number): number {
  const result = db.exec('SELECT count(*) FROM item WHERE _first_seen_commit <= :to AND _last_seen_commit >= :from', {
    ':from': fromCommit,
    ':to': toCommit,
  })[0]
  return result.values[0][0] as number
}

export interface LngLatBox {
  west: number
  south: number
  east: number
  north: number
}

// Whether a reported location could be real. The upstream feed has carried
// incidents very close to (0, 0), probably ones it had no location for.
// Plotting those would put real outages in the Gulf of Guinea.
export function hasUsableLocation({ lat, lng }: { lat: number; lng: number }, box: LngLatBox): boolean {
  return lng >= box.west && lng <= box.east && lat >= box.south && lat <= box.north
}

// Splits incidents by whether they can go on the map. Those that can't are
// still counted and listed, rather than dropped silently.
export function partitionByLocation(
  incidents: IncidentAt[],
  box: LngLatBox,
): { located: IncidentAt[]; unlocated: IncidentAt[] } {
  const located: IncidentAt[] = []
  const unlocated: IncidentAt[] = []
  for (const incident of incidents) {
    ;(hasUsableLocation(incident, box) ? located : unlocated).push(incident)
  }
  return { located, unlocated }
}

// Room to leave around the incidents when zooming to them, as a share of their
// spread on each side.
const FIT_MARGIN = 0.2

// The box to show to have every incident in view with some surroundings, as
// [[west, south], [east, north]], or null if there are none.
export function boundsAround(incidents: { lat: number; lng: number }[]): [[number, number], [number, number]] | null {
  if (incidents.length === 0) return null
  const lats = incidents.map(({ lat }) => lat)
  const lngs = incidents.map(({ lng }) => lng)
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)]
  const x = (east - west) * FIT_MARGIN
  const y = (north - south) * FIT_MARGIN
  return [
    [west - x, south - y],
    [east + x, north + y],
  ]
}

// How much is out of view, from 0 to 1: the share of incidents or of customers
// affected, whichever is larger. One big incident can matter as much as many
// small ones.
export function shareOutOfView(incidents: IncidentAt[], isInView: (incident: IncidentAt) => boolean): number {
  const outside = incidents.filter((incident) => !isInView(incident))
  if (outside.length === 0) return 0
  const customers = (list: IncidentAt[]) => list.reduce((sum, { customersAffected }) => sum + customersAffected, 0)
  return Math.max(outside.length / incidents.length, customers(outside) / Math.max(customers(incidents), 1))
}

export interface IncidentFeatureProperties {
  id: number
  customers: number
  // About to leave the list (see queryLeavingIds).
  leaving: boolean
}

export function incidentFeatures(
  incidents: IncidentAt[],
  leaving: ReadonlySet<number> = new Set(),
): FeatureCollection<Point, IncidentFeatureProperties> {
  return {
    type: 'FeatureCollection',
    features: incidents.map((incident) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [incident.lng, incident.lat] },
      properties: { id: incident.id, customers: incident.customersAffected, leaving: leaving.has(incident.id) },
    })),
  }
}
