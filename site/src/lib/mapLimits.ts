type Bounds = [[number, number], [number, number]]

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

// Keeps a map center inside bounds ([[west, south], [east, north]]). Since the
// center is the middle of the view, that caps how much of the view can lie
// past any edge of the bounds at half, at every zoom level and screen size.
export function clampCenter(center: { lng: number; lat: number }, bounds: Bounds): [number, number] {
  const [[west, south], [east, north]] = bounds
  return [clamp(center.lng, west, east), clamp(center.lat, south, north)]
}
