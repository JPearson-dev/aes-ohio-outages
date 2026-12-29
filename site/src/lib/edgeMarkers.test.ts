import { describe, expect, it } from 'vitest'
import {
  EDGE_MARKER_MAX_LENGTH,
  EDGE_MARKER_MIN_LENGTH,
  edgeMarkerLength,
  edgeMarkers,
  edgePosition,
  markerNear,
  markerPoints,
  pointOnEdge,
} from './edgeMarkers'

const VIEW = { width: 400, height: 200 }

describe('edgeMarkerLength', () => {
  it('stays between its minimum and maximum', () => {
    expect(edgeMarkerLength(0)).toBe(EDGE_MARKER_MIN_LENGTH)
    expect(edgeMarkerLength(1)).toBe(EDGE_MARKER_MIN_LENGTH)
    expect(edgeMarkerLength(1_000_000)).toBe(EDGE_MARKER_MAX_LENGTH)
  })

  it('grows with customers in between', () => {
    expect(edgeMarkerLength(100)).toBeGreaterThan(edgeMarkerLength(10))
  })
})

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

describe('edgeMarkers', () => {
  it('ignores incidents in view', () => {
    expect(edgeMarkers([{ x: 50, y: 50, customersAffected: 5 }], VIEW)).toEqual([])
  })

  it('keeps distant markers separate and merges ones that would overlap', () => {
    const markers = edgeMarkers(
      [
        { x: 200, y: -100, customersAffected: 10 },
        { x: 204, y: -100, customersAffected: 30 },
        { x: 200, y: 300, customersAffected: 7 },
      ],
      VIEW,
    )
    expect(markers.map((m) => [m.incidents, m.customersAffected])).toEqual([
      [2, 40],
      [1, 7],
    ])
  })

  it('merges across the top-left corner, where the border starts and ends', () => {
    // Just right of the corner, and just below it.
    const markers = edgeMarkers(
      [
        { x: -190, y: -100, customersAffected: 1 },
        { x: -200, y: -95, customersAffected: 1 },
      ],
      VIEW,
    )
    expect(markers).toHaveLength(1)
    expect(markers[0].incidents).toBe(2)
  })

  it('never loses an incident or leaves overlaps, however many there are', () => {
    const incidents = Array.from({ length: 400 }, (_, i) => ({
      x: 200 + 1000 * Math.cos(i),
      y: 100 + 1000 * Math.sin(i),
      customersAffected: (i * 37) % 500,
    }))
    const markers = edgeMarkers(incidents, VIEW)
    expect(markers.reduce((n, m) => n + m.incidents, 0)).toBe(400)
    const total = markers.reduce((n, m) => n + m.length, 0)
    expect(total).toBeLessThanOrEqual(2 * (VIEW.width + VIEW.height))
  })
})

describe('markerPoints', () => {
  it('bends around a corner', () => {
    const marker = { at: 400, length: 40, incidents: 1, customersAffected: 1 }
    expect(markerPoints(marker, VIEW)).toEqual([
      [380, 0],
      [400, 0],
      [400, 20],
    ])
  })
})

describe('markerNear', () => {
  const top = { at: 100, length: 40, incidents: 1, customersAffected: 1 }
  const corner = { at: 400, length: 40, incidents: 1, customersAffected: 1 }
  const near = (x: number, y: number) => markerNear([top, corner], [x, y], VIEW, 16)

  it('finds a marker from anywhere along it, and slightly off it', () => {
    expect(near(85, 3)).toBe(top)
    expect(near(110, 15)).toBe(top)
    expect(near(130, 0)).toBe(top)
  })

  it('finds a marker on both sides of a corner', () => {
    expect(near(385, 2)).toBe(corner)
    expect(near(398, 18)).toBe(corner)
  })

  it('is null away from every marker', () => {
    expect(near(100, 17)).toBeNull()
    expect(near(200, 0)).toBeNull()
  })

  it('picks the nearer of two neighbors', () => {
    const next = { ...top, at: 154 }
    expect(markerNear([top, next], [124, 0], VIEW, 16)).toBe(top)
    expect(markerNear([top, next], [130, 0], VIEW, 16)).toBe(next)
  })
})
