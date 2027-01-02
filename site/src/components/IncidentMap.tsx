/**
 * Map of the incidents active at the selected moment.
 *
 * * Basemap: OpenFreeMap (no key), light or dark to match the page
 * * Context: county lines and AES Ohio's certified-territory outline, if
 *   built (see docs/maps.md); the map works without them
 * * Data: one circle per incident, area proportional to customers affected,
 *   at the page's selected moment. Incidents outside
 *   the view show as a band along the map's edge (IncidentEdgeMarkers)
 * * Clicking an incident opens its history in a side panel (IncidentPanel).
 *   Incidents with no usable location open from the line above the map
 * * Deliberately not here (yet): clustering/aggregation, zoom-dependent
 *   styling
 *
 * Default-exported and lazy-loaded by its page, so MapLibre (by far the largest
 * dependency) doesn't hold up everything else.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Layer, Map, Marker, Source, type LayerProps, type MapLayerMouseEvent, type MapRef } from '@vis.gl/react-maplibre'
import { LngLat, setWorkerUrl, type ExpressionSpecification, type LngLatBoundsLike, type TransformConstrainFunction } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
import {
  BASEMAP_STYLE_URL,
  COUNTY_LINES_GEOJSON_PATH,
  MAP_AREA,
  MAP_MAX_FIT_ZOOM,
  MAP_MIN_ZOOM,
  PLAUSIBLE_INCIDENT_BOUNDS,
  SHOW_COUNTIES,
  SITE_ROOT,
  TERRITORY_GEOJSON_PATH,
} from '../config'
import { UPDATE_INTERVAL_MS } from '../lib/dataGaps'
import { countyLabel, nearestReport, queryIncidentHistory, reportAt, type IncidentHistory } from '../lib/incidentHistory'
import {
  boundsAround,
  hasUsableLocation,
  incidentFeatures,
  partitionByLocation,
  queryIncidentsAt,
  queryLeavingIds,
  shareOutOfView,
} from '../lib/incidents'
import { clampCenter } from '../lib/mapLimits'
import { queryProbableMerges } from '../lib/merges'
import { nearestMomentIndex, type Moment, type MomentSelection } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'
import { useTheme } from '../lib/theme'
import { useCompactLayout } from '../lib/useMediaQuery'
import { CollapsibleCredits } from './CollapsibleCredits'
import { IncidentEdgeMarkers } from './IncidentEdgeMarkers'
import { IncidentPanel } from './IncidentPanel'
import { InfoTooltip } from './InfoTooltip'
import { SidePanel } from './SidePanel'
import { UnlocatedIncidents } from './UnlocatedIncidents'
import styles from './IncidentMap.module.css'

// MapLibre's ESM build looks for its worker next to its own module URL,
// which stops being true once Vite bundles it into a chunk. Vite's
// `?worker&url` emits the worker as its own asset and gives back its URL.
setWorkerUrl(maplibreWorkerUrl)

// Same orange as "Customers affected" on the heartbeat chart: these circles
// are that quantity, split out per incident.
const INCIDENT_COLOR = '#E69F00'
// For incidents about to leave the list. From the same
// colorblind-safe palette.
const LEAVING_COLOR = '#009E73'

const PALETTE = {
  light: { territory: '#3b4a5a', county: '#b3b3b3', incidentStroke: '#7a4f00', selected: '#0b5fff' },
  dark: { territory: '#a9bccf', county: '#4a4a4a', incidentStroke: '#1b1b1b', selected: '#6cb6ff' },
}

// Circle radius grows with sqrt(customers), so circle *area* tracks
// customers affected. Clamped at both ends: a 1-customer incident stays
// visible, and the largest ones (a few thousand customers) don't swallow
// their neighbors.
const RADIUS_MIN_PX = 3
const RADIUS_MAX_PX = 24
const SQRT_CUSTOMERS_AT_MAX = 70 // ~4,900 customers

function radiusFor(customers: number): number {
  const s = Math.min(Math.max(Math.sqrt(customers), 1), SQRT_CUSTOMERS_AT_MAX)
  return RADIUS_MIN_PX + ((s - 1) * (RADIUS_MAX_PX - RADIUS_MIN_PX)) / (SQRT_CUSTOMERS_AT_MAX - 1)
}

// The same scale as radiusFor, as a MapLibre expression (interpolate clamps
// outside its stops, matching radiusFor's clamping).
const RADIUS_EXPRESSION: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['sqrt', ['get', 'customers']],
  1,
  RADIUS_MIN_PX,
  SQRT_CUSTOMERS_AT_MAX,
  RADIUS_MAX_PX,
]

// A ring just outside the circle.
const SELECTED_RADIUS_EXPRESSION: ExpressionSpecification = ['+', RADIUS_EXPRESSION, 3]

const INTERACTIVE_LAYERS = ['incidents']

// How far from a circle a click can be and still count: the smallest ones are
// only a few pixels across.
const CLICK_SLACK_PX = 8
// Space to leave between a just-opened incident and the panel.
const PANEL_CLEARANCE_PX = 60

// The incident under a click: the topmost circle there, or else the nearest
// one within the slack.
function incidentAtClick({ target: map, point }: MapLayerMouseEvent): { id: number; x: number; y: number } | null {
  const hits = map.queryRenderedFeatures(point, { layers: INTERACTIVE_LAYERS })
  const candidates =
    hits.length > 0
      ? hits.slice(0, 1)
      : map.queryRenderedFeatures(
          [
            [point.x - CLICK_SLACK_PX, point.y - CLICK_SLACK_PX],
            [point.x + CLICK_SLACK_PX, point.y + CLICK_SLACK_PX],
          ],
          { layers: INTERACTIVE_LAYERS },
        )
  let nearest: { id: number; x: number; y: number } | null = null
  let nearestDistance = Infinity
  for (const { geometry, properties } of candidates) {
    if (geometry.type !== 'Point') continue
    const { x, y } = map.project(geometry.coordinates as [number, number])
    const distance = Math.hypot(x - point.x, y - point.y)
    if (distance < nearestDistance) {
      nearest = { id: properties.id as number, x, y }
      nearestDistance = distance
    }
  }
  return nearest
}

function absentLabel({ firstCommit, lastCommit }: IncidentHistory, commitId: number): string {
  if (commitId < firstCommit) return 'Not listed yet'
  return commitId > lastCommit ? 'No longer listed' : 'Not listed at this time'
}

const LEGEND_SIZES = [1, 100, 1000]

// OpenFreeMap's tiles include county lines from this zoom, in more detail than
// ours, so ours stop there. Positron draws the tiles' lines itself; the dark
// style doesn't, so we add a layer for them (see tileCountyLine).
const TILE_COUNTY_ZOOM = 9

const MAX_ZOOM = 22

// For zooming to the incidents.
const FIT_OPTIONS = { padding: 12, maxZoom: MAP_MAX_FIT_ZOOM }

// Replaces MapLibre's own limits, so it has to apply the zoom range too.
const constrainToArea: TransformConstrainFunction = (center, zoom) => ({
  center: new LngLat(...clampCenter(center, MAP_AREA)),
  zoom: Math.min(Math.max(zoom, MAP_MIN_ZOOM), MAX_ZOOM),
})

// Differences too small to be worth a click.
const FITTED_SLACK_PX = 30
const FITTED_SLACK_ZOOM = 0.2
// How much has to be out of view for the zoom button to stand out.
const MUCH_OUT_OF_VIEW = 0.25

// What the zoom button has to offer: nothing, a better view of what's mostly
// in view already, or much that isn't in view.
type ZoomOffer = 'none' | 'minor' | 'major'

// Whether fitting the map to these bounds would leave it about where it is.
function isFitted(map: MapRef, bounds: LngLatBoundsLike): boolean {
  const { clientWidth, clientHeight } = map.getContainer()
  // In a hidden tab there's nothing to fit. Resizing checks again.
  if (clientWidth === 0 || clientHeight === 0) return true
  const camera = map.cameraForBounds(bounds, FIT_OPTIONS)
  if (!camera?.center || camera.zoom === undefined) return true
  // Where it would really end up, within the map's limits.
  const { center, zoom } = constrainToArea(LngLat.convert(camera.center), camera.zoom)
  const there = map.project(center)
  const here = map.project(map.getCenter())
  return (
    Math.abs(zoom - map.getZoom()) < FITTED_SLACK_ZOOM &&
    Math.hypot(there.x - here.x, there.y - here.y) < FITTED_SLACK_PX &&
    Math.abs(map.getBearing()) < 1
  )
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

// Outlines are committed static files that may not have been built yet (see
// docs/maps.md), so a missing file just means no outline, not an error.
// Returns null until (and unless) the file loads.
function useOutline(path: string): FeatureCollection | null {
  const [outline, setOutline] = useState<FeatureCollection | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`${SITE_ROOT}/${path}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: FeatureCollection | null) => {
        if (!cancelled) setOutline(data)
      })
      .catch(() => {
        if (!cancelled) setOutline(null)
      })
    return () => {
      cancelled = true
    }
  }, [path])

  return outline
}

const numberFormat = new Intl.NumberFormat('en-US')

function plural(count: number, noun: string): string {
  return `${numberFormat.format(count)} ${noun}${count === 1 ? '' : 's'}`
}

const MAP_INFO = [
  { label: 'Circles', text: 'one incident each, sized by customers affected. Click one for its history.' },
  {
    label: 'Green',
    text: "off AES Ohio's list within 30 minutes, or a bit longer while playing. Usually means power is back.",
  },
  { label: 'Locations', text: 'approximate. AES Ohio shifts them by a different amount each update. We keep each one where it was first reported unless it really moves.' },
  { label: 'Outline', text: "AES Ohio's certified service territory." },
  {
    label: 'Customer count',
    text: "can be slightly more than on the timeline, where AES Ohio's own total leaves out incidents with no county.",
  },
]

interface IncidentMapProps extends MomentSelection {
  dbState: HistoryDbState
  // The incident whose history is in the side panel.
  openIncidentId: number | null
  onOpenIncident: (id: number | null) => void
  // Whether time is playing. The zoom button's label holds still meanwhile.
  playing: boolean
  // Marks incidents that will leave the list within this much time. This is
  // known from later data, not predicted, so there are none at the latest
  // moment or just before a hole in the data.
  markLeavingWithinMs: number
}

export default function IncidentMap({
  dbState,
  moments,
  selectedIndex,
  onSelectIndex,
  openIncidentId,
  onOpenIncident,
  playing,
  markLeavingWithinMs,
}: IncidentMapProps) {
  const dark = useTheme() === 'dark'
  const palette = dark ? PALETTE.dark : PALETTE.light
  // Whether the list of incidents that can't be on the map is open. An
  // incident opened from it covers it, and goes back to it.
  const [listOpen, setListOpen] = useState(false)
  const closePanel = useCallback(() => {
    setListOpen(false)
    onOpenIncident(null)
  }, [onOpenIncident])
  const [overIncident, setOverIncident] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const mapRef = useRef<MapRef>(null)

  // Where the map sits in a scrolling page, plain scrolling and one-finger
  // drags scroll the page, and ctrl/cmd+scroll or two fingers move the map. In
  // the compact layout nothing else scrolls, so they all move the map.
  const compact = useCompactLayout()
  useEffect(() => {
    // The map's prop only counts when it's created.
    const gestures = mapRef.current?.getMap().cooperativeGestures
    if (compact) gestures?.disable()
    else gestures?.enable()
  }, [compact])
  // Where the clicked incident was, until the panel it opened has been laid out.
  const justClicked = useRef<{ map: MapLayerMouseEvent['target']; x: number; y: number } | null>(null)

  // If the panel is on top of the incident at a point, slide the map to
  // uncover it.
  const uncover = (map: MapLayerMouseEvent['target'], clicked: { x: number; y: number }) => {
    if (!panel.current) return
    const { left, top } = map.getContainer().getBoundingClientRect()
    // From its size, not its position, which is still animating.
    const { offsetWidth, offsetHeight } = panel.current
    const isSheet = offsetWidth >= document.documentElement.clientWidth
    const pastPanel = isSheet
      ? top + clicked.y - (window.innerHeight - offsetHeight - PANEL_CLEARANCE_PX)
      : left + clicked.x - (document.documentElement.clientWidth - offsetWidth - PANEL_CLEARANCE_PX)
    const room = isSheet ? clicked.y : clicked.x
    if (pastPanel > 0 && pastPanel < room) map.panBy(isSheet ? [0, pastPanel] : [pastPanel, 0])
  }
  const openHistory = useMemo(
    () => (dbState.status === 'ready' && openIncidentId !== null ? queryIncidentHistory(dbState.db, openIncidentId) : null),
    [dbState, openIncidentId],
  )
  const openMerges = useMemo(
    () =>
      dbState.status === 'ready' && openIncidentId !== null
        ? queryProbableMerges(dbState.db, openIncidentId)
        : { into: [], from: [] },
    [dbState, openIncidentId],
  )
  const onMapClick = (event: MapLayerMouseEvent) => {
    const clicked = incidentAtClick(event)
    if (!clicked) return
    // Tells IncidentEdgeMarkers not to act on this click too.
    event.preventDefault()
    if (clicked.id === openIncidentId) {
      // Not the second half of a double click, which zooms: the first half
      // may have just opened it.
      if (event.originalEvent.detail < 2) closePanel()
      return
    }
    justClicked.current = { map: event.target, x: clicked.x, y: clicked.y }
    setListOpen(false)
    onOpenIncident(clicked.id)
  }

  const territory = useOutline(TERRITORY_GEOJSON_PATH)
  const countyLines = useOutline(COUNTY_LINES_GEOJSON_PATH)

  const moment = moments[selectedIndex] as Moment | undefined

  // Where to mark the open incident at a moment it isn't listed: its first
  // reported location if that's still to come, or else its latest by then.
  let absent: { lat: number; lng: number; label: string } | null = null
  if (openHistory && moment && !reportAt(openHistory, moment.commitId)) {
    const report = nearestReport(openHistory, moment.commitId)
    if (hasUsableLocation(report, PLAUSIBLE_INCIDENT_BOUNDS)) {
      const { lat, lng } = report
      absent = { lat, lng, label: absentLabel(openHistory, moment.commitId) }
    }
  }

  // If an incident opened from somewhere else (its ID, or a link in the panel)
  // is out of view or under the panel, move it to the middle of what's left.
  const reveal = (map: MapLayerMouseEvent['target'], { lat, lng }: { lat: number; lng: number }) => {
    if (!panel.current) return
    // It may have just come back from the other tab.
    map.resize()
    const { left, top, width, height } = map.getContainer().getBoundingClientRect()
    const { offsetWidth, offsetHeight } = panel.current
    const isSheet = offsetWidth >= document.documentElement.clientWidth
    const right = isSheet ? width : Math.min(width, document.documentElement.clientWidth - offsetWidth - left)
    const bottom = isSheet ? Math.min(height, window.innerHeight - offsetHeight - top) : height
    const { x, y } = map.project([lng, lat])
    const inside = (at: number, size: number) => at >= PANEL_CLEARANCE_PX && at <= size - PANEL_CLEARANCE_PX
    if (!inside(x, right) || !inside(y, bottom)) map.panBy([x - right / 2, y - bottom / 2])
  }

  const incidents = useMemo(
    () => (dbState.status === 'ready' && moment ? queryIncidentsAt(dbState.db, moment.commitId) : []),
    [dbState, moment],
  )
  const { located, unlocated } = useMemo(() => partitionByLocation(incidents, PLAUSIBLE_INCIDENT_BOUNDS), [incidents])
  // Not on every move of the incident or the time, just when opening one.
  const lastOpenId = useRef(openIncidentId)
  useEffect(() => {
    if (openIncidentId === lastOpenId.current) return
    lastOpenId.current = openIncidentId
    const clicked = justClicked.current
    justClicked.current = null
    if (clicked) {
      uncover(clicked.map, clicked)
      return
    }
    // Null until the map has loaded, which fits the view to it anyway.
    const map = mapRef.current?.getMap()
    const open = absent ?? located.find((incident) => incident.id === openIncidentId)
    if (map && open) reveal(map, open)
  })
  // There's rarely more than one, so looking up each one's history is cheap.
  const unlocatedHistories = useMemo(
    () =>
      dbState.status === 'ready'
        ? unlocated
            .map((incident) => queryIncidentHistory(dbState.db, incident.id))
            .filter((history): history is IncidentHistory => history !== null)
        : [],
    [dbState, unlocated],
  )
  const leaving = useMemo(() => {
    if (dbState.status !== 'ready' || !moment) return undefined
    const until = moment.chartMs + markLeavingWithinMs
    let by = nearestMomentIndex(moments, until)
    // Updates drift by a minute or two, but one well past the limit is on the
    // far side of a hole, and doesn't say when an incident left.
    if (moments[by].chartMs > until + UPDATE_INTERVAL_MS / 2) by--
    return queryLeavingIds(dbState.db, moment.commitId, moments[Math.max(by, selectedIndex)].commitId)
  }, [dbState, moments, moment, selectedIndex, markLeavingWithinMs])
  const features = useMemo(() => incidentFeatures(located, leaving), [located, leaving])
  const [zoomOffer, setZoomOffer] = useState<ZoomOffer>('none')
  // With no incidents, that's the whole area, but only offered while paused.
  const fitTarget = useMemo(() => boundsAround(located) ?? (playing ? null : MAP_AREA), [located, playing])
  const updateZoomOffer = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const view = map.getBounds()
    const outOfView = shareOutOfView(located, ({ lng, lat }) => view.contains([lng, lat]))
    setZoomOffer(!fitTarget || isFitted(map, fitTarget) ? 'none' : outOfView >= MUCH_OUT_OF_VIEW ? 'major' : 'minor')
  }, [located, fitTarget])
  useEffect(updateZoomOffer, [updateZoomOffer])
  const customersTotal = incidents.reduce((sum, incident) => sum + incident.customersAffected, 0)

  if (dbState.status === 'loading') {
    return <p className={styles.status}>Loading incident data…</p>
  }

  if (dbState.status === 'error') {
    return <p className={styles.status}>Couldn't load incident data: {dbState.message}</p>
  }

  if (!moment) {
    return <p className={styles.status}>No incident data yet.</p>
  }

  const unlocatedCounty = unlocatedHistories.length === 1 ? countyLabel(unlocatedHistories[0]) : null
  const unlocatedCustomers = unlocated.reduce((sum, incident) => sum + incident.customersAffected, 0)
  const unlocatedDetails = [plural(unlocatedCustomers, 'customer'), unlocatedCounty].filter(Boolean).join(', ')

  // The outlines' layers exist from the start, hidden until their data loads,
  // so they always stay beneath the incidents whatever order files arrive in.
  // Hidden layers also keep their source's credit out of the attribution.
  const countyLine: LayerProps = {
    id: 'county-line',
    type: 'line',
    maxzoom: TILE_COUNTY_ZOOM,
    layout: { visibility: SHOW_COUNTIES && countyLines ? 'visible' : 'none' },
    paint: { 'line-color': palette.county, 'line-width': 1 },
  }
  // The basemap's own county lines, for the dark style. Same source and layer
  // names as Positron's equivalent.
  const tileCountyLine: LayerProps = {
    id: 'tile-county-line',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    minzoom: TILE_COUNTY_ZOOM,
    filter: ['all', ['==', ['get', 'admin_level'], 6], ['!=', ['get', 'maritime'], 1]],
    layout: { visibility: SHOW_COUNTIES && dark ? 'visible' : 'none' },
    paint: { 'line-color': palette.county, 'line-width': 1 },
  }
  const territoryVisibility = { visibility: territory ? 'visible' : 'none' } as const
  const territoryFill: LayerProps = {
    id: 'territory-fill',
    type: 'fill',
    layout: territoryVisibility,
    paint: { 'fill-color': palette.territory, 'fill-opacity': 0.06 },
  }
  const territoryLine: LayerProps = {
    id: 'territory-line',
    type: 'line',
    layout: territoryVisibility,
    paint: { 'line-color': palette.territory, 'line-width': 1.5, 'line-opacity': 0.8 },
  }
  const incidentCircles: LayerProps = {
    id: 'incidents',
    type: 'circle',
    // Higher sort keys draw on top: negating customers puts small incidents
    // over large ones, so a big circle can't hide a small one beneath it.
    layout: { 'circle-sort-key': ['-', ['get', 'customers']] },
    paint: {
      'circle-radius': RADIUS_EXPRESSION,
      'circle-color': ['case', ['get', 'leaving'], LEAVING_COLOR, INCIDENT_COLOR],
      'circle-opacity': 0.75,
      'circle-stroke-color': palette.incidentStroke,
      'circle-stroke-width': 1,
      'circle-stroke-opacity': 0.8,
    },
  }

  const selectedIncident: LayerProps = {
    id: 'incident-selected',
    type: 'circle',
    filter: ['==', ['get', 'id'], openIncidentId ?? -1],
    paint: {
      'circle-radius': SELECTED_RADIUS_EXPRESSION,
      'circle-opacity': 0,
      'circle-stroke-color': palette.selected,
      'circle-stroke-width': 3,
    },
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.heading}>
        <h2>Incident Map</h2>
        <InfoTooltip text={MAP_INFO} />
      </div>

      <div className={styles.summaryRow}>
        <div className={styles.summary}>
          <p>
            {plural(incidents.length, 'incident')}, {plural(customersTotal, 'customer')}
            <span className={styles.affected}> affected</span>
          </p>
          {unlocated.length > 0 && (
            <button
              type="button"
              className={styles.unlocated}
              title="AES Ohio gave no usable location"
              onClick={() => {
                setListOpen(unlocated.length > 1)
                onOpenIncident(unlocated.length === 1 ? unlocated[0].id : null)
              }}
            >
              {numberFormat.format(unlocated.length)} not on the map ({unlocatedDetails})
            </button>
          )}
        </div>
        <button
          type="button"
          className={styles.fit}
          // Not really disabled, which would drop keyboard focus after each use.
          aria-disabled={zoomOffer === 'none'}
          data-offer={zoomOffer}
          onClick={() => {
            if (fitTarget && zoomOffer !== 'none') mapRef.current?.fitBounds(fitTarget, FIT_OPTIONS)
          }}
        >
          {located.length === 0 && !playing ? 'Show whole area' : compact ? 'Zoom to fit' : 'Zoom to incidents'}
        </button>
      </div>

      <div className={styles.mapWrap}>
        <Map
          ref={mapRef}
          // Only on opening: moving the map while time changes would make it
          // hard to follow, and undo the viewer's own panning and zooming.
          initialViewState={{
            bounds: boundsAround(absent ? [...located, absent] : located) ?? MAP_AREA,
            fitBoundsOptions: FIT_OPTIONS,
          }}
          onLoad={({ target: map }) => {
            const open = absent ?? located.find((incident) => incident.id === openIncidentId)
            if (open) uncover(map, map.project([open.lng, open.lat]))
            updateZoomOffer()
          }}
          onMove={updateZoomOffer}
          onResize={updateZoomOffer}
          mapStyle={dark ? BASEMAP_STYLE_URL.dark : BASEMAP_STYLE_URL.light}
          minZoom={MAP_MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          transformConstrain={constrainToArea}
          cooperativeGestures={!compact}
          attributionControl={{ compact: true }}
          interactiveLayerIds={INTERACTIVE_LAYERS}
          onClick={onMapClick}
          onMouseEnter={() => setOverIncident(true)}
          onMouseLeave={() => setOverIncident(false)}
          cursor={overIncident ? 'pointer' : ''}
          style={{ width: '100%', height: '100%' }}
        >
          <CollapsibleCredits />
          <Source id="counties" type="geojson" data={countyLines ?? EMPTY} attribution="Counties: US Census Bureau">
            <Layer {...countyLine} />
          </Source>
          <Layer {...tileCountyLine} />
          <Source
            id="territory"
            type="geojson"
            data={territory ?? EMPTY}
            attribution='Territory: <a href="https://puco.ohio.gov/">PUCO</a>'
          >
            <Layer {...territoryFill} />
            <Layer {...territoryLine} />
          </Source>
          <Source id="incidents" type="geojson" data={features} attribution="Outages: AES Ohio">
            <Layer {...incidentCircles} />
            <Layer {...selectedIncident} />
          </Source>
          {absent && (
            <Marker longitude={absent.lng} latitude={absent.lat} className={styles.absentMarker}>
              <div className={styles.absent}>
                <span>{absent.label}</span>
              </div>
            </Marker>
          )}
          <IncidentEdgeMarkers incidents={located} color={INCIDENT_COLOR} outlineColor={palette.incidentStroke} />
        </Map>
      </div>

      <div className={styles.legend} aria-label="Circle size legend">
        <span>Customers affected per incident:</span>
        {LEGEND_SIZES.map((customers) => {
          const r = radiusFor(customers)
          return (
            <span key={customers} className={styles.legendItem}>
              <svg width={r * 2 + 2} height={r * 2 + 2} aria-hidden="true">
                <circle
                  cx={r + 1}
                  cy={r + 1}
                  r={r}
                  fill={INCIDENT_COLOR}
                  fillOpacity={0.75}
                  stroke={palette.incidentStroke}
                  strokeOpacity={0.8}
                />
              </svg>
              {numberFormat.format(customers)}
            </span>
          )
        })}
        <span className={styles.legendItem}>
          <svg width={12} height={12} aria-hidden="true">
            <circle cx={6} cy={6} r={5} fill={LEAVING_COLOR} stroke={palette.incidentStroke} />
          </svg>
          Leaving the list soon
        </span>
        <span className={`${styles.legendItem} ${styles.edgeLegend}`}>
          <svg width={54} height={16} aria-hidden="true">
            <path
              d="M0.5,0.5C2,7 6,7 12,7C22,7 24,15 32,15C40,15 42,7 47,7C51,7 53,5 53.5,0.5Z"
              fill={INCIDENT_COLOR}
              stroke={palette.incidentStroke}
            />
          </svg>
          Incidents past the map's edge (thicker = more customers)
        </span>
      </div>

      {(openIncidentId !== null || listOpen) && (
        <SidePanel
          ref={panel}
          title={openIncidentId !== null ? `Incident ${openIncidentId}` : 'Not on the map'}
          onClose={closePanel}
          onBack={openIncidentId !== null && listOpen ? () => onOpenIncident(null) : undefined}
        >
          {openIncidentId !== null ? (
            <IncidentPanel
              history={openHistory}
              merges={openMerges}
              onOpenIncident={onOpenIncident}
              moments={moments}
              selectedIndex={selectedIndex}
              onSelectIndex={onSelectIndex}
            />
          ) : (
            <UnlocatedIncidents
              histories={unlocatedHistories}
              moments={moments}
              moment={moment}
              onOpen={onOpenIncident}
            />
          )}
        </SidePanel>
      )}
    </div>
  )
}
