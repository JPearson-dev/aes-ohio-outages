// Shapes the band along the map's edge that stands for incidents outside the
// view. Each incident adds a smooth bump where the line from the center of
// the view to it crosses the border; bumps add up, so the band is thickest
// towards the most customers. Everything varies continuously with the
// incidents' positions, so bumps slide together and apart as the map moves
// instead of snapping. Pure pixel geometry, so it doesn't depend on MapLibre;
// IncidentEdgeMarkers draws the result.
//
// Positions along the border ("at") are pixels clockwise from the view's
// top-left corner.

export interface ScreenIncident {
  id: number
  x: number
  y: number
  customersAffected: number
}

export interface ViewSize {
  width: number
  height: number
}

// One thicker spot of the band, and the incidents it stands for.
export interface EdgeSegment {
  start: number
  end: number
  // Average position of its incidents, weighted by customers.
  at: number
  // Most customers first; ties go to the one closest to the view.
  incidents: ScreenIncident[]
  customersAffected: number
}

export interface EdgeBand {
  view: ViewSize
  // Band thickness every `step` pixels around the border.
  step: number
  thickness: number[]
  segments: EdgeSegment[]
}

// Even one customer gets the minimum, thick enough not to pass for a smudge.
export const EDGE_MIN_THICKNESS = 7
// (IncidentMap.module.css keeps the attribution clear of the maximum.)
export const EDGE_MAX_THICKNESS = 30
// Customers in one direction at which thickness stops growing: 40 squared.
const SQRT_CUSTOMERS_AT_MAX = 40
// How far a bump reaches to each side.
const MIN_REACH = 14
const MAX_REACH = 36
// Distance over which the band's ends taper to nothing.
const END_TAPER = 6
// Distance past the edge over which an incident's bump rises to full height.
const GROW_IN = 8
// Two neighboring peaks count as one segment unless the band dips below this
// fraction of the lower one between them.
const SEPARATE_BELOW = 0.8
const TARGET_STEP = 2

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function perimeterOf({ width, height }: ViewSize): number {
  return 2 * (width + height)
}

function modulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}

function distanceOutside(x: number, y: number, { width, height }: ViewSize): number {
  return Math.hypot(Math.max(-x, x - width, 0), Math.max(-y, y - height, 0))
}

// Where the straight line from the view's center to an off-view point crosses
// the border, so the band shows which way to pan. Null if the point is in view.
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

// The inverse: the border point at a position. With an inset, the point that
// far inside the border instead (which also miters the band around corners).
export function pointOnEdge(at: number, view: ViewSize, inset = 0): [number, number] {
  const { width, height } = view
  const s = modulo(at, perimeterOf(view))
  let point: [number, number]
  if (s <= width) point = [s, 0]
  else if (s <= width + height) point = [width, s - width]
  else if (s <= 2 * width + height) point = [2 * width + height - s, height]
  else point = [0, perimeterOf(view) - s]
  return [clamp(point[0], inset, width - inset), clamp(point[1], inset, height - inset)]
}

export function edgeBand(incidents: ScreenIncident[], view: ViewSize): EdgeBand {
  if (view.width <= 0 || view.height <= 0) return { view, step: TARGET_STEP, thickness: [], segments: [] }
  const perimeter = perimeterOf(view)
  const count = Math.round(perimeter / TARGET_STEP)
  const step = perimeter / count

  // For each sample: customers, summed over the bumps there, and the minimum
  // thickness, tapered at the ends of the band.
  const customers = new Array<number>(count).fill(0)
  const base = new Array<number>(count).fill(0)
  const placed: { at: number; incident: ScreenIncident }[] = []
  for (const incident of incidents) {
    const at = edgePosition(incident.x, incident.y, view)
    if (at === null) continue
    placed.push({ at, incident })
    const grown = Math.min(distanceOutside(incident.x, incident.y, view) / GROW_IN, 1)
    const size = Math.min(Math.sqrt(incident.customersAffected) / SQRT_CUSTOMERS_AT_MAX, 1)
    const reach = MIN_REACH + size * (MAX_REACH - MIN_REACH)
    for (let i = Math.ceil((at - reach) / step); i * step < at + reach; i++) {
      const offset = Math.abs(i * step - at)
      const sample = modulo(i, count)
      // Thickness goes by the square root, so squaring makes it rise evenly.
      customers[sample] += grown ** 2 * incident.customersAffected * Math.cos(((offset / reach) * Math.PI) / 2) ** 2
      const end = 1 - Math.min((reach - offset) / END_TAPER, 1)
      base[sample] = Math.max(base[sample], grown * EDGE_MIN_THICKNESS * Math.sqrt(1 - end * end))
    }
  }

  const thickness = customers.map((total, i) => {
    const extra = Math.min(Math.sqrt(total) / SQRT_CUSTOMERS_AT_MAX, 1)
    return base[i] + extra * (EDGE_MAX_THICKNESS - EDGE_MIN_THICKNESS)
  })

  return { view, step, thickness, segments: segmentsOf(thickness, step, placed, view) }
}

// Sample ranges [from, to) where the band is visible. to can run past the end
// of the array for a range that wraps around the top-left corner.
function visibleRuns(thickness: number[]): [number, number][] {
  const count = thickness.length
  const gap = thickness.findIndex((t) => t === 0)
  if (gap === -1) return count > 0 ? [[0, count]] : []
  const runs: [number, number][] = []
  let from: number | null = null
  for (let i = gap; i <= gap + count; i++) {
    const visible = thickness[i % count] > 0
    if (visible && from === null) from = i
    if (!visible && from !== null) {
      runs.push([from, i])
      from = null
    }
  }
  return runs
}

// Splits one visible run at its dips. Returns the ranges between splits.
function splitAtDips(thickness: number[], [from, to]: [number, number]): [number, number][] {
  const at = (i: number) => thickness[i % thickness.length]
  // Alternating peaks and the dips between them.
  const peaks: number[] = []
  const dips: number[] = []
  let rising = true
  let extreme = from
  for (let i = from + 1; i < to; i++) {
    if (rising ? at(i) >= at(extreme) : at(i) <= at(extreme)) {
      extreme = i
      continue
    }
    ;(rising ? peaks : dips).push(extreme)
    rising = !rising
    extreme = i
  }
  if (rising) peaks.push(extreme)
  // A run always tapers off, so a trailing dip has no peak after it.
  dips.length = Math.max(peaks.length - 1, 0)

  // Join the least separate pair of peaks until all are clearly separate.
  for (;;) {
    let shallowest = -1
    let shallowestRatio = SEPARATE_BELOW
    dips.forEach((dip, i) => {
      const ratio = at(dip) / Math.min(at(peaks[i]), at(peaks[i + 1]))
      if (ratio >= shallowestRatio) {
        shallowest = i
        shallowestRatio = ratio
      }
    })
    if (shallowest === -1) break
    dips.splice(shallowest, 1)
    const lower = at(peaks[shallowest]) < at(peaks[shallowest + 1]) ? shallowest : shallowest + 1
    peaks.splice(lower, 1)
  }

  const bounds = [from, ...dips, to]
  return bounds.slice(1).map((end, i) => [bounds[i], end])
}

function segmentsOf(
  thickness: number[],
  step: number,
  placed: { at: number; incident: ScreenIncident }[],
  view: ViewSize,
): EdgeSegment[] {
  const perimeter = perimeterOf(view)
  const segments: EdgeSegment[] = []
  for (const range of visibleRuns(thickness).flatMap((run) => splitAtDips(thickness, run))) {
    const [start, end] = range.map((i) => i * step)
    const members = placed
      .map(({ at, incident }) => ({ at: start + modulo(at - start, perimeter), incident }))
      .filter(({ at }) => at < end)
    if (members.length === 0) continue
    const weight = ({ incident }: { incident: ScreenIncident }) => Math.max(incident.customersAffected, 1)
    const totalWeight = members.reduce((sum, member) => sum + weight(member), 0)
    segments.push({
      start,
      end,
      at: members.reduce((sum, member) => sum + member.at * weight(member), 0) / totalWeight,
      incidents: members
        .map(({ incident }) => incident)
        .sort(
          (a, b) =>
            b.customersAffected - a.customersAffected || distanceOutside(a.x, a.y, view) - distanceOutside(b.x, b.y, view),
        ),
      customersAffected: members.reduce((sum, { incident }) => sum + incident.customersAffected, 0),
    })
  }
  return segments
}

export function thicknessAt({ thickness, step }: EdgeBand, at: number): number {
  return thickness[modulo(Math.round(at / step), thickness.length)] ?? 0
}

// Outlines to draw: one closed polygon per visible stretch, or just the part
// between two positions.
export function bandPolygons(band: EdgeBand, only?: { start: number; end: number }): [number, number][][] {
  const { view, step, thickness } = band
  const perimeter = perimeterOf(view)
  const runs = only
    ? [[Math.round(only.start / step), Math.round(only.end / step)]]
    : // One sample further each way, where the thickness is zero.
      visibleRuns(thickness).map(([from, to]) => [from - 1, to])
  return runs.map(([from, to]) => {
    const inner: [number, number][] = []
    for (let i = from; i <= to; i++) inner.push(pointOnEdge(i * step, view, thickness[modulo(i, thickness.length)]))
    // Back along the border, by way of any corners in between.
    const corners = [0, view.width, view.width + view.height, 2 * view.width + view.height]
    const between = [-perimeter, 0, perimeter]
      .flatMap((turn) => corners.map((corner) => corner + turn))
      .filter((corner) => corner > from * step && corner < to * step)
      .sort((a, b) => b - a)
    const outer = [to * step, ...between, from * step].map((at) => pointOnEdge(at, view))
    return [...inner, ...outer]
  })
}

// The segment under a point in the view, with some slack around it: the band
// can be thin, and the pointer shouldn't lose it at every small gap.
export function segmentNear(band: EdgeBand, [x, y]: [number, number], slack: number): EdgeSegment | null {
  const { width, height } = band.view
  const perimeter = perimeterOf(band.view)
  const sides = [
    { at: x, inward: y },
    { at: width + y, inward: width - x },
    { at: width + height + (width - x), inward: height - y },
    { at: 2 * width + height + (height - y), inward: x },
  ]
  let nearest: EdgeSegment | null = null
  let nearestDistance = slack
  for (const segment of band.segments) {
    for (const { at, inward } of sides) {
      // Signed distance along the border past the segment's nearer end.
      const fromStart = modulo(at - segment.start, perimeter)
      const length = segment.end - segment.start
      const beside = fromStart <= length ? 0 : Math.min(fromStart - length, perimeter - fromStart)
      const above = Math.max(inward - (beside === 0 ? thicknessAt(band, at) : 0), 0)
      const distance = Math.hypot(beside, above)
      if (distance <= nearestDistance) {
        nearest = segment
        nearestDistance = distance
      }
    }
  }
  return nearest
}
