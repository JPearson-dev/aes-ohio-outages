import { useEffect, useReducer, useRef, useState } from 'react'
import { useMap } from '@vis.gl/react-maplibre'
import type { MapMouseEvent } from 'maplibre-gl'
import {
  bandPolygons,
  edgeBand,
  pointOnEdge,
  segmentNear,
  thicknessAt,
  type EdgeBand,
  type EdgeSegment,
} from '../lib/edgeMarkers'
import type { IncidentAt } from '../lib/incidents'
import styles from './IncidentEdgeMarkers.module.css'

// How far off the band the pointer can be and still count as on it.
const HIT_SLACK = 10
const TOOLTIP_GAP = 9

const numberFormat = new Intl.NumberFormat('en-US')

function plural(count: number, noun: string): string {
  return `${numberFormat.format(count)} ${noun}${count === 1 ? '' : 's'}`
}

function pathOf(polygons: [number, number][][]): string {
  return polygons
    .map((points) => `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`)
    .join('')
}

interface IncidentEdgeMarkersProps {
  incidents: IncidentAt[]
  color: string
  outlineColor: string
}

// A band along the map's edge for incidents outside the view, thickest in the
// directions with the most customers affected. Hovering or tapping a thicker
// spot shows its totals; clicking it (or tapping again) pans to its largest
// incident. Must be rendered inside a <Map>.
export function IncidentEdgeMarkers({ incidents, color, outlineColor }: IncidentEdgeMarkersProps) {
  const { current: map } = useMap()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  // Where the pointer is over the map, in pixels. The open tooltip is worked
  // out from this on every draw rather than from events on the band: its
  // segments move and merge as the map is dragged, and the tooltip should
  // follow along instead of closing and reopening.
  const [pointer, setPointer] = useState<{ at: [number, number]; touch: boolean } | null>(null)

  let band: EdgeBand | null = null
  let active: EdgeSegment | null = null
  if (map) {
    const { clientWidth: width, clientHeight: height } = map.getContainer()
    band = edgeBand(
      incidents.map(({ id, lng, lat, customersAffected }) => {
        const { x, y } = map.project([lng, lat])
        return { id, x, y, customersAffected }
      }),
      { width, height },
    )
    active = pointer && segmentNear(band, pointer.at, HIT_SLACK)
  }

  // What the last draw showed, for the map's event handlers.
  const latest = useRef({ band, active, incidents })
  useEffect(() => {
    latest.current = { band, active, incidents }
  })

  // Whether a tap landed on the segment whose tooltip was already open. The
  // first tap only opens it, since touchscreens have no hover.
  const tappedOpenSegment = useRef(false)

  useEffect(() => {
    if (!map) return
    const container = map.getContainer()
    const onPointer = (event: PointerEvent) => {
      const { left, top } = container.getBoundingClientRect()
      const at: [number, number] = [event.clientX - left, event.clientY - top]
      const touch = event.pointerType === 'touch'
      if (event.type === 'pointerdown') {
        const { band, active } = latest.current
        tappedOpenSegment.current =
          touch && active !== null && band !== null && segmentNear(band, at, HIT_SLACK) === active
      }
      setPointer({ at, touch })
    }
    // Lifting a finger also counts as leaving, but a tapped tooltip should
    // stay open until the next tap.
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') setPointer(null)
    }
    // MapLibre doesn't report a drag as a click.
    const onClick = (event: MapMouseEvent) => {
      // The click was already used, to open an incident.
      if (event.defaultPrevented) return
      const { band, incidents } = latest.current
      const segment = band && segmentNear(band, [event.point.x, event.point.y], HIT_SLACK)
      const touch = (event.originalEvent as PointerEvent).pointerType === 'touch'
      if (!segment || (touch && !tappedOpenSegment.current)) return
      const target = incidents.find(({ id }) => id === segment.incidents[0].id)
      if (target) map.easeTo({ center: [target.lng, target.lat], duration: 700 })
    }
    map.on('move', redraw)
    map.on('resize', redraw)
    map.on('click', onClick)
    container.addEventListener('pointermove', onPointer)
    container.addEventListener('pointerdown', onPointer)
    container.addEventListener('pointerleave', onLeave)
    return () => {
      map.off('move', redraw)
      map.off('resize', redraw)
      map.off('click', onClick)
      container.removeEventListener('pointermove', onPointer)
      container.removeEventListener('pointerdown', onPointer)
      container.removeEventListener('pointerleave', onLeave)
    }
  }, [map])

  const clickable = active !== null
  useEffect(() => {
    if (map) map.getCanvas().style.cursor = clickable ? 'pointer' : ''
  }, [map, clickable])

  if (!band || band.segments.length === 0) return null

  const outside = band.segments.flatMap((segment) => segment.incidents)
  const outsideCustomers = outside.reduce((sum, incident) => sum + incident.customersAffected, 0)

  return (
    <>
      <svg
        className={styles.overlay}
        width={band.view.width}
        height={band.view.height}
        role="img"
        aria-label={`Outside the view: ${plural(outside.length, 'incident')}, ${plural(outsideCustomers, 'customer')} affected`}
      >
        <path d={pathOf(bandPolygons(band))} fill={color} stroke={outlineColor} />
        {active && <path className={styles.active} d={pathOf(bandPolygons(band, active))} />}
      </svg>
      {active && <SegmentTooltip band={band} segment={active} touch={pointer?.touch ?? false} />}
    </>
  )
}

function SegmentTooltip({ band, segment, touch }: { band: EdgeBand; segment: EdgeSegment; touch: boolean }) {
  const { width, height } = band.view
  const [x, y] = pointOnEdge(segment.at, band.view)
  const [left, top] = pointOnEdge(segment.at, band.view, thicknessAt(band, segment.at) + TOOLTIP_GAP)
  const largest = segment.incidents[0]
  return (
    <div
      className={styles.tooltip}
      aria-hidden="true"
      style={{
        left,
        top,
        // Shifting by its own size in proportion to how far across the map it
        // is keeps the tooltip inside the map along every edge.
        transform: `translate(${(-x / width) * 100}%, ${(-y / height) * 100}%)`,
      }}
    >
      {plural(segment.incidents.length, 'incident')} this way, {plural(segment.customersAffected, 'customer')} affected
      <div className={styles.hint}>
        {touch ? 'Tap again' : 'Click'} to go to{' '}
        {segment.incidents.length === 1 ? 'it' : `the largest (${plural(largest.customersAffected, 'customer')})`}
      </div>
    </div>
  )
}
