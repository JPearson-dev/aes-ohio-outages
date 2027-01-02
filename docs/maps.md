# Maps

## Layer 1: Basemap

**Decision: OpenFreeMap**, public instance, Positron-style vector tiles, rendered via MapLibre GL JS.

* No API key, no registration, no published rate limit on the public instance (`openfreemap.org`, MIT-licensed, tiles built from OpenStreetMap via the OpenMapTiles schema).
* Gives the same flat, low-color look we originally wanted from Carto Positron, without a key to manage.
* If the public instance ever becomes unreliable, OpenFreeMap publishes the same tiles as downloadable PMTiles archives for self-hosting — so switching to the "Self-hosted PMTiles" fallback below is a config change, not a new data source.
* Required attribution: `© OpenMapTiles © OpenStreetMap contributors` (must stay visible on the map in the eventual site build).
* **Usage terms** (checked 2026-12-28): nothing is required beyond that attribution. Don't bulk-download or pre-fetch tiles. Sponsoring is optional.
* **Implemented** in `site/src/components/IncidentMap.tsx`, style URLs in `site/src/config.ts` (`BASEMAP_STYLE_URL`). The attribution comes from the style's own source metadata, so MapLibre's attribution control shows it without the site repeating it.
* **Dark mode:** when the page is dark (the system's setting, or the button in the footer), the map uses OpenFreeMap's `dark` style (forked from OpenMapTiles' Dark Matter, the same family as Positron) instead of Positron, so the map doesn't sit as a bright rectangle in a dark page. Same provider, same attribution, no extra decision surface.

Rejected:

* **Carto Positron**: as of ~August 2026, Carto now requires a free API key for basemap tile requests it previously served anonymously. That reintroduces the "someone has to go get a key before their fork works" friction we ruled Google Maps out for, with no benefit over OpenFreeMap for this project.
* **Stadia Maps**: still requires an API key; no advantage over OpenFreeMap here.
* **Self-hosted PMTiles**: kept as a documented fallback, not the default. Adds ~15-20MB to the repo and a tile-build step for something OpenFreeMap already serves for free.
* **Google Maps**: ruled out previously — API key/billing management burden for anyone forking the project.

## Layer 2: Geographic Context

**Counties — Decision: US Census Bureau TIGER cartographic boundary files** (`cb_<year>_us_county_500k`), not OGRIP.

* Public domain (US government work), one national pipeline, and already generalized for small-scale thematic mapping — appropriate since this layer is for orientation, not analysis.
* OGRIP would mean a second, Ohio-specific source/schema just for boundaries this doc already calls "stable enough for any changes to be noise." Not worth the extra maintenance surface.
* **Which counties to keep — decision:** every county the map can show, about 380, so the lines don't stop partway across the view. *Changed from the earlier choice of only the ~24 counties in the upstream data.* The area is a box in the script, sized from the map's pan and zoom limits (below).
* Pipeline: pull the national cartographic boundary file, filter to that box, simplify with `mapshaper`, convert to lines (so shared borders are stored once), commit the resulting GeoJSON.
* **Implemented** as `site/scripts/build-counties.mjs` (`npm run build-geo:counties` from `site/`), using the 2025 file, 200 m simplification and 0.001° coordinates (~100 m). It fails if the result doesn't cover the box.
* **Display:** `SHOW_COUNTIES` in `site/src/config.ts` turns our county layers on or off. They're on by default, and there's no setting for viewers. These lines are used below zoom 9. From there OpenFreeMap's tiles have more detailed ones: Positron draws them itself, and the map adds a layer for them in dark mode, since the dark style doesn't.

**Pan and zoom limits — decision:** the map's center can't leave the AES area's bounding box (`MAP_AREA` in `site/src/config.ts`; a plain rectangle, not the territory outline), so at most half the view is past the box's edge at any zoom. `MAP_MIN_ZOOM` (6.5) limits zooming out. Implemented with MapLibre's `transformConstrain`, since `maxBounds` is a fixed box that doesn't scale with zoom.

**AES service territory outline — Decision: PUCO certified service areas**, as served by ODOT's TIMS ArcGIS server (`tims.dot.state.oh.us/ags/rest/services/Boundaries/PUCO_Electric_Service_Areas/MapServer/0`, described there as "Electric service provider boundaries from the Public Utilities Commission of Ohio (PUCO). Update frequency: Annual."), filtered to AES Ohio. *Changed from the earlier choice of EIA's dataset; see the next bullet.*

* Why PUCO over EIA's Electric Retail Service Territories: in Ohio, PUCO is the body that establishes and maps each distribution utility's certified territory (ORC 4933.81-.90), so this is the primary source rather than a national compilation of it (EIA's layer is the HIFLD/ORNL dataset). The ODOT service also answers a filtered query as WGS84 GeoJSON directly, so the pipeline is one request, no national extract to download and discard.
* What it is and isn't: a *certified* territory is where AES Ohio has the right and obligation to serve, not a map of where its customers actually are. Incidents can still appear slightly outside it, since AES offsets incident locations (see the README).
* Same tool (`mapshaper`) to simplify before committing; keep only the simplified derived file in the repo, not the raw response.
* **Implemented** as `site/scripts/build-territory.mjs` (`npm run build-geo:territory` from `site/`). `npm run build-geo` builds this and the counties; the manual **Build Map Boundaries** workflow (`.github/workflows/build-geo.yml`) runs that in CI and commits the result. The script fails loudly unless the query matches exactly one company and the output lands inside a sanity box around Ohio, so a renamed company or changed projection can't quietly produce a wrong outline. Simplification: `mapshaper -dissolve -simplify interval=100 keep-shapes` (100 m tolerance, well under a pixel at the map's opening zoom), coordinates rounded to 0.0001° (~11 m).
* **Incidents outside the outline are mostly AES's location shifts, not real** (checked 2027-01-01). 470 of 7,251 first reported spots (6.5%) are outside PUCO's full-detail boundary, in other companies' territory.
  * The shifts account for nearly all of them. They can move a spot farther than the wandering in [schema.md](schema.md) quirk #9 shows. We don't give details, since those would help undo the shifts.
  * About 30 (0.4%) can't be explained that way. These could be real customers across the line, lines passing through, or mistakes in either AES's locations or PUCO's boundary. We can't tell which.
  * It isn't about `T` incidents: only 6 of the 470 are `T`. Outside incidents are also about the usual size.
  * So being outside the outline isn't a sign that an incident is wrong, and shouldn't be used to filter them.
* **AES's own outline is different** (checked 2027-01-01). Its outage map draws one fixed shape of 776 points, written into the page's script, and says it's approximate. It follows roughly the same outer edge as ours (half of it is within about 0.3 miles), but has no holes, and covers about 5,460 square miles against our 3,710.
  * Nearly all of the extra is other companies' certified territory in PUCO's data, mostly rural co-ops: Pioneer Electric (about 740 square miles), Midwest, Darke Rural, Logan County and Union Rural. Almost none of it is unassigned.
  * So ours is the more accurate one, and the holes are real.
  * We don't keep a copy: nothing uses it, and unlike PUCO's public record, it's AES's own drawing with no stated permission to reuse it. To compare again, it's the list of `google.maps.LatLng` points in `/Outages/dist/bundle_OH.js`.
* If the outline file is missing, the map simply draws without it.

**Coordinate reference system — decision:** reproject everything to WGS84 (EPSG:4326) at build time. TIGER cartographic files ship in NAD83 (EPSG:4269); MapLibre/GeoJSON expect WGS84 (the territory query asks the server for WGS84 output directly with `outSR=4326`), and it must match the plain lat/lng the incident data already uses (`mapshaper -proj wgs84` in the same pass as simplification/filtering).

**Reproducibility — decision:** capture the fetch/filter/reproject/simplify steps as a checked-in script (`site/scripts/build-territory.mjs` and `build-counties.mjs`) rather than one-off manual commands, so refreshing these layers later doesn't depend on someone's shell history. Matches how `fetch.py`/`update-data.sh` already scripts the incident pipeline instead of hand-editing outputs.

**Simplification target — decision:** simplify aggressively (`mapshaper -simplify`) since this is a visual backdrop, not analytical geometry — indistinguishable-at-render-scale beats precise. No hard byte budget needed; "does it still look right zoomed to the service area" is the bar.

**Attribution captions — decision:** credit the boundary sources in the map UI (e.g. a small credits line) even when public-domain government data doesn't legally require it. Consistent with this project's general practice of being explicit about data provenance. **Implemented** for the territory ("Territory: PUCO"), the counties ("Counties: US Census Bureau") and the incidents ("Outages: AES Ohio") as GeoJSON source attributions, so they appear in MapLibre's attribution control alongside the basemap's.

**Storage for both layers:** static GeoJSON files on the `main` branch, not the `data` branch — these change rarely and aren't part of the 15-minute polling pipeline. Specifically `site/public/geo/`, served as plain static files and fetched by the map at runtime, rather than `src/assets/geo/` bundled into the JS: the map is lazy-loaded anyway, and a separate file means a boundary refresh doesn't change any script's hash.

* Update cadence is manual/occasional (e.g. yearly, or when AES's territory is reported to have changed), triggered by re-running the build script above, possibly not automated.
* The service territory outline keeps its history in normal git commits on `main` — that satisfies "AES service area should maybe retain historical versions" from the original notes without extra tooling.
* Counties don't need that: a fresh pull just replaces the file.

## Layer 3: Outage Incidents

This is the outage data; see [schema.md](schema.md)

**Implemented** as one circle per incident active at the selected moment — the same moment, and the same "active at commit C" query (`site/src/lib/incidents.ts`), as the size distribution chart, so the two can't disagree about which incidents existed.

* **Size:** circle *area* tracks customers affected (radius grows with the square root), clamped so a 1-customer incident stays visible and the largest don't swallow their neighbors. Smaller incidents draw on top of larger ones. A legend under the map shows 1 / 100 / 1,000 customers at the same scale.
* **Color:** the heartbeat chart's "Customers affected" orange; context layers (territory) stay neutral so the data is the only color on the map.
* **Opening view:** zoomed to the incidents at that moment with a 20% margin, but no closer than about 25 miles top to bottom (`MAP_MAX_FIT_ZOOM`), or the whole area if there are none. After that only the viewer moves the map, so it holds still while time changes. Opening an incident counts: the map slides if the incident would be under the panel, or is out of view after being opened by its ID or from another incident's panel. Otherwise, incidents out of view show along its edge, and **Zoom to incidents** fits it to them again. That button is gray when the map is already about there or nothing is listed during playback, plain when it would move but most of the data is in view, and fades to blue when a quarter or more of the incidents or customers are out of view. With no incidents it says **Show whole area**, except during playback, when a changing label would be distracting.
* **Location as of the moment:** `--full-versions` gives every version row its own lat/lng, so an incident that AES moved between polls is drawn where it was at the time.
* **Incidents with no usable location** (see schema.md quirk #8) are counted but not drawn — plotting them would put real outages off the coast of Africa. The summary line above the map links to them: straight to the incident's side panel if there's one, or to a list (`UnlocatedIncidents.tsx`) if there are more, with a back button from each incident. The incident panel says why it isn't on the map. As of 2026-12-28 there had never been more than one at a time.
* **Incidents outside the view** show as a band along the map's edge (`IncidentEdgeMarkers.tsx`, geometry in `lib/edgeMarkers.ts`), thickest in the directions with the most customers affected.
  * Each incident adds a smooth bump where a line from the center of the view to it crosses the border, and bumps add up. Because everything varies continuously, spots merge and split gradually as the map moves.
  * Thickness grows with the square root of customers in that direction, from 7px (so even one customer is unmistakable) to a 30px cap at ~1,600. Color is fixed.
  * The band is divided at clear dips into segments. Hovering or tapping a segment shows its totals; clicking (or tapping again) pans to its largest incident, or the closest of equally large ones, without changing the zoom.
  * No library: a search of npm (Dec 2026) found only clustering plugins, nothing maintained for off-view indicators in MapLibre.
* **Clicking an incident** opens its history in a side panel (`IncidentPanel.tsx`, framed by `SidePanel.tsx`; a bottom sheet on phones): headline numbers, customers over time, and a table of changes. Clicking it again closes the panel, as do ✕ and Esc; clicking elsewhere on the map doesn't, so the map can be used with the panel open. Its scrub bar moves the page's shared selected moment, so the map and charts follow, with the incident ringed on the map. At a time when the incident wasn't listed, a dashed ring labeled "Not listed yet" or "No longer listed" marks its first or last reported spot instead, and the scrub bar fades and points towards the selected time. If it seems to have merged with others, it links to them (`probable_merge`, see [incident-links.md](incident-links.md)). It has no map of its own, because incidents almost never really move. When one does, the table says "Location changed". AES's routine shifts are left out, on the map too (`pinned_location`, see [schema.md](schema.md)).
* **Not yet:** clustering/aggregation of the circles or zoom-dependent styling.
