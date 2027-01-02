// Draws the woven cord beside the About page, from the plug to the footer.

type Point = [number, number]

// Where the plug's own cord leaves it, and where that ends.
const PLUG_CORD: [Point, Point] = [
  [135.5, 171.5],
  [156.5, 207.9],
]
// From there until it points straight down.
const HEAD_HEIGHT = 300
const HEAD: Point[] = [PLUG_CORD[1], [168, 228], [184, 262], [184, HEAD_HEIGHT]]
// The rest, stretched to fit. Here the height is 1.
const BENDS: Point[][] = [
  [[184, 0], [184, 0.11], [28, 0.1], [28, 0.22]],
  [[28, 0.22], [28, 0.34], [176, 0.34], [176, 0.46]],
  [[176, 0.46], [176, 0.58], [52, 0.58], [52, 0.69]],
  [[52, 0.69], [52, 0.8], [156, 0.79], [156, 0.88]],
  [[156, 0.88], [156, 0.97], [120, 0.96], [120, 1]],
]

const WIDTH = 20.2
const STRANDS = 5
// How far along the cord each thread shows before going under the next.
const STITCH = 8
// How much the stitches lean, across each strand.
const LEAN = 2

function onCurve([a, b, c, d]: Point[], t: number): Point {
  const at = (axis: 0 | 1) =>
    (1 - t) ** 3 * a[axis] + 3 * (1 - t) ** 2 * t * b[axis] + 3 * (1 - t) * t ** 2 * c[axis] + t ** 3 * d[axis]
  return [at(0), at(1)]
}

const alongCurve = (curve: Point[], steps: number) =>
  Array.from({ length: steps }, (_, i) => onCurve(curve, (i + 1) / steps))

const format = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`

export interface Cord {
  // Its middle, to draw WIDTH wide.
  line: string
  width: number
  // The threads on top of that, in two colors.
  dark: string
  darkest: string
}

// SVG paths for a cord that reaches a height, in pixels.
export function wovenCord(height: number): Cord {
  const rest = Math.max(height - HEAD_HEIGHT, 1)
  const middle: Point[] = [
    ...PLUG_CORD,
    ...alongCurve(HEAD, 40),
    ...BENDS.flatMap((bend) => alongCurve(bend.map(([x, y]): Point => [x, HEAD_HEIGHT + y * rest]), 100)),
  ]
  const lengths = [0]
  for (let i = 1; i < middle.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(middle[i][0] - middle[i - 1][0], middle[i][1] - middle[i - 1][1]))
  }
  const total = lengths[lengths.length - 1]

  // A point some distance along the cord, and to one side of its middle.
  const at = (distance: number, side: number): Point => {
    const along = Math.min(Math.max(distance, 0), total)
    const i = Math.min(Math.max(lengths.findIndex((length) => length >= along), 1), middle.length - 1)
    const [[x1, y1], [x2, y2]] = [middle[i - 1], middle[i]]
    const length = lengths[i] - lengths[i - 1]
    const t = (along - lengths[i - 1]) / length
    return [x1 + (x2 - x1) * t - ((y2 - y1) / length) * side, y1 + (y2 - y1) * t + ((x2 - x1) / length) * side]
  }

  // Every other stitch of each strand, with the strands taking turns.
  const strandWidth = WIDTH / STRANDS
  const threads = (strand: number) => {
    const side = -WIDTH / 2 + strand * strandWidth
    const stitches: string[] = []
    for (let start = strand % 2 === 0 ? -STITCH : 0; start < total; start += 2 * STITCH) {
      const end = start + STITCH
      const corners = [at(start, side), at(end, side), at(end + LEAN, side + strandWidth), at(start + LEAN, side + strandWidth)]
      stitches.push(`${format(corners)}Z`)
    }
    return stitches.join('')
  }
  const strands = Array.from({ length: STRANDS }, (_, strand) => strand)
  return {
    line: format(middle),
    width: WIDTH,
    dark: strands.filter((strand) => strand % 2 === 1).map(threads).join(''),
    darkest: strands.filter((strand) => strand % 2 === 0).map(threads).join(''),
  }
}

// The collar's ridges, in the logo's coordinates: half as wide as each of these,
// from the plug down.
const RIDGES = [90, 80, 71, 63, 56, 50]
const COLLAR_CENTER = 512
// Where the left and right sides start. The left is lower, so that the top
// meets the edge of Ohio. Both sides end together, square with the cord.
const COLLAR_TOP = { left: 762, right: 724 }
const COLLAR_BOTTOM = 934
const RIDGE_GAP = 8
const RIDGE_CORNER = 10

// An SVG path for the collar around the cord, with ridges like a real plug's. The
// first is left open at the top, so that it has no line between it and the plug.
export function collarRidges(): string {
  return RIDGES.map((half, i) => {
    const edge = (top: number, ridge: number) => top + ((COLLAR_BOTTOM - top) * ridge) / RIDGES.length
    const [left, right] = [COLLAR_CENTER - half, COLLAR_CENTER + half]
    const corners: Point[] = [
      [left, edge(COLLAR_TOP.left, i)],
      [right, edge(COLLAR_TOP.right, i)],
      [right, edge(COLLAR_TOP.right, i + 1) - RIDGE_GAP],
      [left, edge(COLLAR_TOP.left, i + 1) - RIDGE_GAP],
    ]
    // Each corner is a curve between points a little way along its two sides.
    const toward = ([x1, y1]: Point, [x2, y2]: Point) => {
      const t = RIDGE_CORNER / Math.hypot(x2 - x1, y2 - y1)
      return `${(x1 + (x2 - x1) * t).toFixed(1)} ${(y1 + (y2 - y1) * t).toFixed(1)}`
    }
    const rounded = corners.map((corner, k) => {
      const [before, after] = [corners[(k + 3) % 4], corners[(k + 1) % 4]]
      return `${toward(corner, before)}Q${corner[0]} ${corner[1].toFixed(1)} ${toward(corner, after)}`
    })
    if (i === 0) return `M${corners[1].join(' ')}L${rounded[2]}L${rounded[3]}L${corners[0].join(' ')}`
    return `M${rounded.join('L')}Z`
  }).join('')
}
