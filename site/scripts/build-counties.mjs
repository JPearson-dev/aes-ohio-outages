#!/usr/bin/env node
// Builds site/public/geo/county-lines.geojson: county lines for everywhere
// the site's map can show, from the US Census Bureau's cartographic boundary
// files, simplified with mapshaper for use as a map backdrop. See docs/maps.md
// for why this source and why the output is committed rather than fetched at
// build time.
//
//   node site/scripts/build-counties.mjs                    # fetch, write output
//   node site/scripts/build-counties.mjs --input counties.zip  # skip the fetch
//
// Only Node built-ins plus mapshaper, run via npx, as in build-territory.mjs.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Vintage of the Census file. County lines rarely change, so bump this only
// when there's a reason to.
const YEAR = 2025
const SOURCE_URL = `https://www2.census.gov/geo/tiger/GENZ${YEAR}/shp/cb_${YEAR}_us_county_500k.zip`
// Every county touching this box is included. It's the farthest the map can
// show: MAP_AREA in site/src/config.ts plus half of a 960x480 map at
// MAP_MIN_ZOOM on each side. Widen it if any of those grow.
const BOX = { west: -88.6, south: 37.7, east: -79.3, north: 42.3 }
const MAPSHAPER = 'mapshaper@0.7.101' // keep in step with build-territory.mjs
// Coarser than the territory: the map only uses these lines below zoom 9,
// where a pixel is at least ~120 m.
const SIMPLIFY_METERS = 200
const COORDINATE_PRECISION = 0.001 // ~100 m

const here = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = path.resolve(here, '../public/geo/county-lines.geojson')

const { values: args } = parseArgs({
  options: {
    input: { type: 'string' },
    out: { type: 'string', default: DEFAULT_OUT },
  },
})

function fail(message) {
  console.error(`build-counties: ${message}`)
  process.exit(1)
}

async function fetchCounties(destination) {
  console.log(`Fetching ${SOURCE_URL}`)
  const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(120_000) })
  if (!response.ok) fail(`HTTP ${response.status} ${response.statusText} from ${SOURCE_URL}`)
  writeFileSync(destination, Buffer.from(await response.arrayBuffer()))
}

const work = mkdtempSync(path.join(tmpdir(), 'build-counties-'))
const simplifiedPath = path.join(work, 'simplified.geojson')
let inputPath = args.input
if (!inputPath) {
  inputPath = path.join(work, 'counties.zip')
  await fetchCounties(inputPath)
}

execFileSync(
  'npx',
  [
    '--yes',
    MAPSHAPER,
    inputPath,
    '-filter',
    `this.bounds[2] > ${BOX.west} && this.bounds[0] < ${BOX.east} && this.bounds[3] > ${BOX.south} && this.bounds[1] < ${BOX.north}`,
    // The source is NAD83; GeoJSON and MapLibre expect WGS84.
    '-proj',
    'wgs84',
    '-simplify',
    `interval=${SIMPLIFY_METERS}`,
    'keep-shapes',
    '-clean',
    // Lines rather than polygons, so borders shared by two counties are stored
    // (and drawn) once. The map doesn't need to know which county is which.
    '-lines',
    '-filter-fields',
    '-dissolve',
    '-o',
    simplifiedPath,
    'format=geojson',
    `precision=${COORDINATE_PRECISION}`,
  ],
  { stdio: 'inherit' },
)

// Attribute-free layers come out as a GeometryCollection; wrap the geometry
// in a feature so the output is always a FeatureCollection.
const simplified = JSON.parse(readFileSync(simplifiedPath, 'utf-8'))
const geometries = simplified.geometries ?? simplified.features?.map((feature) => feature.geometry) ?? []
if (geometries.length !== 1 || geometries[0].type !== 'MultiLineString') {
  fail(`expected one MultiLineString, got: ${geometries.map((geometry) => geometry.type).join(', ') || 'nothing'}`)
}
const points = geometries[0].coordinates.flat()
const bbox = points.reduce(
  ([west, south, east, north], [lng, lat]) => [
    Math.min(west, lng),
    Math.min(south, lat),
    Math.max(east, lng),
    Math.max(north, lat),
  ],
  [Infinity, Infinity, -Infinity, -Infinity],
)
// Whole counties are kept, so they should overshoot the box on every side,
// but only by about a county's width.
const [west, south, east, north] = bbox
const overshoot = [BOX.west - west, BOX.south - south, east - BOX.east, north - BOX.north]
if (overshoot.some((degrees) => degrees < 0 || degrees > 2)) {
  fail(`output bbox [${bbox.join(', ')}] doesn't fit the expected area - check the source's projection`)
}

mkdirSync(path.dirname(args.out), { recursive: true })
const output = `${JSON.stringify({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: {}, geometry: geometries[0] }],
})}\n`
writeFileSync(args.out, output)
console.log(
  `Wrote ${path.relative(process.cwd(), args.out)}: ${points.length} vertices, ` +
    `${(output.length / 1024).toFixed(1)} KiB, bbox [${bbox.join(', ')}]`,
)
