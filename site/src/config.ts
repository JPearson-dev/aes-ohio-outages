// Forks: update these to point at your own fork's data branch.
export const GITHUB_OWNER = 'JPearson-dev'
export const GITHUB_REPO = 'aes-ohio-outages'
const DATA_BRANCH = 'data'

export const DATA_BASE_URL = `https://cdn.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@${DATA_BRANCH}`
export const GITHUB_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`

// AES Ohio's own pages, for what this site can't do.
export const AES_OUTAGE_MAP_URL = 'https://myprofile.aes-ohio.com/Outages/Outages.html'
export const AES_REPORT_URL = 'https://www.aes-ohio.com/report-your-outage'
export const AES_OUTAGE_PHONE = { label: '877-4OUTAGE', href: 'tel:+18774688243' }

// Root-relative base path the site is actually served from: nothing in dev,
// `/aes-ohio-outages` on GitHub Pages project sites. A fork on a custom
// domain (served from its own root) should override this to ''.
export const SITE_ROOT = import.meta.env.DEV ? '' : `/${GITHUB_REPO}`

// Map basemaps: OpenFreeMap's public instance, which needs no API key (see
// docs/maps.md). Positron is the documented choice; Dark is its dark-mode
// counterpart from the same style family, used when the page is dark too.
// Pointing these at a self-hosted style is maps.md's documented fallback.
export const BASEMAP_STYLE_URL = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

// Bounding box of the AES Ohio area, not its actual outline, as
// [[west, south], [east, north]]: the territory's extent (lat 39.207-40.809,
// lng -84.815 to -83.150), rounded outward, which also covers everywhere
// incidents have appeared as of Nov 2026. It's the map's opening view, and the map's center can't leave it, so at any zoom at most
// half of the view is past the area's edge.
export const MAP_AREA: [[number, number], [number, number]] = [
  [-84.85, 39.2],
  [-83.1, 40.85],
]

// Far enough out for the whole area to fit on a phone. Lowering this shows
// more of the surroundings: widen BOX in scripts/build-counties.mjs to match.
export const MAP_MIN_ZOOM = 6.5

// Opening the map, or its Zoom to incidents button, zooms to where the incidents are, but no closer than this:
// about 25 miles top to bottom, enough to recognize the area around a single
// incident. Locations are approximate anyway.
export const MAP_MAX_FIT_ZOOM = 9.5

// Incidents whose coordinates fall outside this box are treated as having
// no usable location - see partitionByLocation. Deliberately generous (well
// past Ohio's borders) so it only catches coordinates that are clearly
// broken, not ones that are merely surprising.
export const PLAUSIBLE_INCIDENT_BOUNDS = { west: -86.5, south: 37.5, east: -80, north: 42.5 }

// Simplified AES Ohio certified-territory outline, built by
// `npm run build-geo:territory` (see site/scripts/build-territory.mjs) and committed.
export const TERRITORY_GEOJSON_PATH = 'geo/aes-ohio-territory.geojson'

// Simplified county lines for the area the map can show, built by
// `npm run build-geo:counties` (see site/scripts/build-counties.mjs) and
// committed. Set SHOW_COUNTIES to false to leave them off the map.
export const COUNTY_LINES_GEOJSON_PATH = 'geo/county-lines.geojson'
export const SHOW_COUNTIES = true

// What counts as an outage, by customers affected across all of AES Ohio (see
// lib/outages.ts). Chosen from the data for September to December 2026: over
// 90% of the time fewer than 200 customers are out, so that's "near zero".
export const OUTAGE_RULES = {
  // It starts and ends as the total passes this.
  low: 200,
  // It has to reach this. Also how big a new spike has to be to count as
  // another outage rather than more of the same one.
  minPeak: 2000,
  // Major if it adds up to this many customers times hours. Otherwise smaller.
  // Not how long it lasted, since a small total can linger for hours before or
  // after a short spike.
  majorCustomerHours: 10_000,
}

// Colors the background of timelines during outages, to show what's being
// detected. Maybe not permanent.
export const SHOW_OUTAGE_BANDS = true

// The least the axes of Explore's charts can go up to, so that one or two
// incidents don't fill the whole chart.
export const MIN_Y_MAX = 20
export const MIN_SIZE_MAX = 10

// While playing, the axes take this many seconds to grow before a spike, and to
// shrink after it. Longer is steadier, but leaves more empty space around the
// spikes. See lib/steadyAxis.ts.
export const AXIS_EASE_SECONDS = 3
