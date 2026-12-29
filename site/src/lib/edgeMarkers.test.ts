import { describe, expect, it } from 'vitest'
import {
  bandPolygons,
  EDGE_MAX_THICKNESS,
  EDGE_MIN_THICKNESS,
  edgeBand,
  edgePosition,
  pointOnEdge,
  segmentNear,
  thicknessAt,
  type ScreenIncident,
} from './edgeMarkers'

const VIEW = { width: 400, height: 200 }

let nextId = 1
// Straight above the view's top edge would be projected towards the center,
// so place incidents by the border position they should end up at.
function incidentAt(at: number, customersAffected: number, farther = 2): ScreenIncident {
  const [x, y] = pointOnEdge(at, VIEW)
  return { id: nextId++, x: 200 + (x - 200) * farther, y: 100 + (y - 100) * farther, customersAffected }
}

describe('edgePosition', () => {
  it('is null for a point in view', () => {
    expect(edgePosition(10, 10, VIEW)).toBeNull()
  })

  it.each([
    ['above', 200, -500, [200, 0]],
    ['right', 900, 100, [400, 100]],
    ['below', 200, 700, [200, 200]],
    ['left', -300, 100, [0, 100]],
    ['above right, along the line from the center', 400, -100, [300, 0]],
    ['below left, along the line from the center', -200, 200, [0, 150]],
  ])('projects a point %s onto the border', (_, x, y, expected) => {
    expect(pointOnEdge(edgePosition(x, y, VIEW)!, VIEW)).toEqual(expected)
  })
})

describe('band thickness', () => {
  it('is empty when everything is in view', () => {
    const band = edgeBand([{ id: 1, x: 50, y: 50, customersAffected: 5 }], VIEW)
    expect(Math.max(...band.thickness)).toBe(0)
    expect(band.segments).toEqual([])
  })

  it('is at least the minimum for a single customer, or none', () => {
    for (const customers of [0, 1]) {
      expect(thicknessAt(edgeBand([incidentAt(200, customers)], VIEW), 200)).toBeGreaterThanOrEqual(EDGE_MIN_THICKNESS)
    }
  })

  it('never passes the maximum', () => {
    const band = edgeBand([incidentAt(200, 1_000_000), incidentAt(210, 1_000_000)], VIEW)
    expect(Math.max(...band.thickness)).toBeCloseTo(EDGE_MAX_THICKNESS)
  })

  it('is thicker towards more customers, whether from one incident or several', () => {
    const several = Array.from({ length: 10 }, () => incidentAt(300, 50))
    const band = edgeBand([incidentAt(100, 5), ...several], VIEW)
    expect(thicknessAt(band, 300)).toBeGreaterThan(thicknessAt(band, 100) + 5)
    const one = edgeBand([incidentAt(300, 500)], VIEW)
    expect(thicknessAt(band, 300)).toBeCloseTo(thicknessAt(one, 300))
  })

  it('changes gradually as an incident slides past others and off the view', () => {
    const others = [incidentAt(200, 400), incidentAt(260, 30)]
    let previous: number[] | null = null
    let biggestJump = 0
    // Along the top, from in view to well past the edge, 1px at a time.
    for (let i = 0; i < 300; i++) {
      const moving = { id: 0, x: 60 + i, y: 10 - i / 2, customersAffected: 200 }
      const { thickness } = edgeBand([...others, moving], VIEW)
      if (previous) {
        const before = previous
        thickness.forEach((t, j) => {
          // Compare with what was within a few pixels, since sliding a bump's
          // steep end sideways isn't a jump.
          const nearby = [-3, -2, -1, 0, 1, 2, 3].map((d) => before[(j + d + before.length) % before.length])
          biggestJump = Math.max(biggestJump, t - Math.max(...nearby), Math.min(...nearby) - t)
        })
      }
      previous = thickness
    }
    expect(biggestJump).toBeLessThan(2.5)
  })
})

describe('segments', () => {
  it('splits one connected stretch at a clear dip', () => {
    const band = edgeBand([incidentAt(180, 900), incidentAt(215, 1), incidentAt(250, 900)], VIEW)
    expect(thicknessAt(band, 215)).toBeGreaterThan(0)
    expect(band.segments).toHaveLength(2)
  })

  it('joins incidents close enough to read as one spot, largest first', () => {
    const [segment, ...rest] = edgeBand([incidentAt(200, 10), incidentAt(206, 30), incidentAt(203, 20)], VIEW).segments
    expect(rest).toEqual([])
    expect(segment.incidents.map((incident) => incident.customersAffected)).toEqual([30, 20, 10])
    expect(segment.customersAffected).toBe(60)
  })

  it('puts the closest first among equally large incidents', () => {
    const far = incidentAt(200, 10, 5)
    const close = incidentAt(200, 10, 2)
    expect(edgeBand([far, close], VIEW).segments[0].incidents[0]).toBe(close)
  })

  it('stays whole across the top-left corner, where positions wrap around', () => {
    const [segment, ...rest] = edgeBand([incidentAt(3, 10), incidentAt(1197, 10)], VIEW).segments
    expect(rest).toEqual([])
    expect(segment.incidents).toHaveLength(2)
    expect(pointOnEdge(segment.at, VIEW)[0]).toBeCloseTo(0)
  })

  it.each([5, 40, 400])('accounts for each of %i incidents exactly once', (count) => {
    const incidents = Array.from({ length: count }, (_, i) => ({
      id: i,
      x: 200 + 1000 * Math.cos(i),
      y: 100 + 1000 * Math.sin(i),
      customersAffected: (i * 37) % 500,
    }))
    const ids = edgeBand(incidents, VIEW).segments.flatMap((segment) => segment.incidents.map(({ id }) => id))
    expect(ids.sort((a, b) => a - b)).toEqual(incidents.map(({ id }) => id))
  })
})

describe('bandPolygons', () => {
  it('stays inside the view and goes around corners', () => {
    const [polygon, ...rest] = bandPolygons(edgeBand([incidentAt(400, 100)], VIEW))
    expect(rest).toEqual([])
    expect(polygon).toContainEqual([400, 0])
    for (const [x, y] of polygon) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(400)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(200)
    }
  })
})

describe('segmentNear', () => {
  const band = edgeBand([incidentAt(100, 1), incidentAt(300, 2000), incidentAt(1000, 1)], VIEW)
  const near = (x: number, y: number) => segmentNear(band, [x, y], 10)?.customersAffected ?? null

  it('finds a segment on it or just off it, further in where it is thicker', () => {
    expect(near(100, 3)).toBe(1)
    expect(near(100, 14)).toBe(1)
    expect(near(100, 28)).toBeNull()
    expect(near(300, 28)).toBe(2000)
  })

  it('is null away from every segment', () => {
    expect(near(180, 0)).toBeNull()
    expect(near(200, 100)).toBeNull()
  })

  it('works on the other sides too', () => {
    const [x, y] = pointOnEdge(1000, VIEW)
    expect(near(x + 2, y)).toBe(1)
  })
})
