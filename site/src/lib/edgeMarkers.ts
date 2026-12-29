// Places a marker on the map's edge for each incident outside the view, and
// merges markers that would overlap. Pure pixel geometry, so it doesn't
// depend on MapLibre; IncidentEdgeMarkers draws the result.

export interface ScreenIncident {
  x: number
  y: number
  customersAffected: number
}

export interface EdgeMarker {
  // Distance clockwise around the view's border from its top-left corner, to
  // the middle of the marker.
  at: number
  length: number
  incidents: number
  customersAffected: number
}

export interface ViewSize {
  width: number
  height: number
}

// Length grows with sqrt(customers), like the incident circles' radius. The
// minimum is long enough to read as a deliberate mark, not a smudge.
export const EDGE_MARKER_MIN_LENGTH = 18
export const EDGE_MARKER_MAX_LENGTH = 110
const SQRT_CUSTOMERS_AT_MAX = 70 // ~4,900 customers, as for the circles
// Between lengths. Rounded ends add ~4.5px to each side when drawn, so this
// leaves about 5px showing between neighbors.
const GAP = 14

export function edgeMarkerLength(customers: number): number {
  const s = Math.min(Math.max(Math.sqrt(customers), 1), SQRT_CUSTOMERS_AT_MAX)
  return (
    EDGE_MARKER_MIN_LENGTH + ((s - 1) * (EDGE_MARKER_MAX_LENGTH - EDGE_MARKER_MIN_LENGTH)) / (SQRT_CUSTOMERS_AT_MAX - 1)
  )
}

function perimeterOf({ width, height }: ViewSize): number {
  return 2 * (width + height)
}

// Where the straight line from the view's center to an off-view point crosses
// the border, so a marker shows which way to pan. Null if the point is in view.
export function edgePosition(x: number, y: number, view: ViewSize): number | null {
  const { width, height } = view
  if (x >= 0 && x <= width && y >= 0 && y <= height) return null
  const dx = x - width / 2
  const dy = y - height / 2
  const scaleX = width / 2 / Math.abs(dx)
  const scaleY = height / 2 / Math.abs(dy)
  if (scaleX < scaleY) {
    const crossingY = height / 2 + dy * scaleX
    return dx > 0 ? width + crossingY : 2 * width + height + (height - crossingY)
  }
  const crossingX = width / 2 + dx * scaleY
  return dy < 0 ? crossingX : width + height + (width - crossingX)
}

// The inverse: the border point a given distance around from the top left.
export function pointOnEdge(at: number, view: ViewSize): [number, number] {
  const { width, height } = view
  const perimeter = perimeterOf(view)
  const s = ((at % perimeter) + perimeter) % perimeter
  if (s <= width) return [s, 0]
  if (s <= width + height) return [width, s - width]
  if (s <= 2 * width + height) return [2 * width + height - s, height]
  return [0, perimeter - s]
}

// Points to draw a marker through, following the border around any corner
// it spans.
export function markerPoints(marker: EdgeMarker, view: ViewSize): [number, number][] {
  const start = marker.at - marker.length / 2
  const end = marker.at + marker.length / 2
  const perimeter = perimeterOf(view)
  const corners = [0, view.width, view.width + view.height, 2 * view.width + view.height]
  const between = [-perimeter, 0, perimeter]
    .flatMap((turn) => corners.map((corner) => corner + turn))
    .filter((corner) => corner > start && corner < end)
  return [start, ...between, end].map((at) => pointOnEdge(at, view))
}

function distanceToSegment([x, y]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2
  const along = lengthSquared === 0 ? 0 : ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / lengthSquared
  const t = Math.min(Math.max(along, 0), 1)
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)))
}

// The marker nearest a point in the view, if any is within maxDistance.
export function markerNear(
  markers: EdgeMarker[],
  point: [number, number],
  view: ViewSize,
  maxDistance: number,
): EdgeMarker | null {
  let nearest: EdgeMarker | null = null
  let nearestDistance = maxDistance
  for (const marker of markers) {
    const points = markerPoints(marker, view)
    for (let i = 1; i < points.length; i++) {
      const distance = distanceToSegment(point, points[i - 1], points[i])
      if (distance <= nearestDistance) {
        nearest = marker
        nearestDistance = distance
      }
    }
  }
  return nearest
}

function overlaps(before: EdgeMarker, after: EdgeMarker): boolean {
  return after.at - before.at < (before.length + after.length) / 2 + GAP
}

// The merged marker sits between the two, nearer the one with more customers.
function merge(a: EdgeMarker, b: EdgeMarker): EdgeMarker {
  const weightA = Math.max(a.customersAffected, 1)
  const weightB = Math.max(b.customersAffected, 1)
  const customersAffected = a.customersAffected + b.customersAffected
  return {
    at: (a.at * weightA + b.at * weightB) / (weightA + weightB),
    length: edgeMarkerLength(customersAffected),
    incidents: a.incidents + b.incidents,
    customersAffected,
  }
}

export function edgeMarkers(incidents: ScreenIncident[], view: ViewSize): EdgeMarker[] {
  if (view.width <= 0 || view.height <= 0) return []
  const singles: EdgeMarker[] = []
  for (const { x, y, customersAffected } of incidents) {
    const at = edgePosition(x, y, view)
    if (at === null) continue
    singles.push({ at, length: edgeMarkerLength(customersAffected), incidents: 1, customersAffected })
  }
  singles.sort((a, b) => a.at - b.at)

  const merged: EdgeMarker[] = []
  // Adds a marker after the others, absorbing any it now reaches back to.
  const add = (marker: EdgeMarker) => {
    let next = marker
    while (merged.length > 0 && overlaps(merged[merged.length - 1], next)) next = merge(merged.pop()!, next)
    merged.push(next)
  }
  singles.forEach(add)

  // The border is a loop, so the last marker can also reach the first.
  const perimeter = perimeterOf(view)
  while (merged.length > 1) {
    const first = { ...merged[0], at: merged[0].at + perimeter }
    if (!overlaps(merged[merged.length - 1], first)) break
    merged.shift()
    add(first)
  }
  return merged
}
