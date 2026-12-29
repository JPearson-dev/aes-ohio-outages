import { useEffect, useReducer, useState } from 'react'
import { useMap } from '@vis.gl/react-maplibre'
import { edgeMarkers, markerNear, markerPoints, pointOnEdge, type EdgeMarker } from '../lib/edgeMarkers'
import type { IncidentAt } from '../lib/incidents'
import styles from './IncidentEdgeMarkers.module.css'

// Thickness is fixed (length carries the number of customers). With its
// outline this just fits the 10px gap MapLibre leaves below the attribution,
// so neither covers the other.
export const EDGE_MARKER_THICKNESS = 7
const OUTLINE = 1
// How close the pointer must be to a bar. The bars are thin, so this is
// deliberately more than their thickness.
const HIT_DISTANCE = 16
const TOOLTIP_INSET = 16

const numberFormat = new Intl.NumberFormat('en-US')

function describe({ incidents, customersAffected }: EdgeMarker): string {
  return (
    `${numberFormat.format(incidents)} ${incidents === 1 ? 'incident' : 'incidents'} this way, ` +
    `${numberFormat.format(customersAffected)} ${customersAffected === 1 ? 'customer' : 'customers'} affected`
  )
}

interface IncidentEdgeMarkersProps {
  incidents: IncidentAt[]
  color: string
  outlineColor: string
}

// Bars along the map's edge for incidents outside the view, each in the
// direction of the incidents it stands for. Hovering or tapping one shows its
// totals. Must be rendered inside a <Map>.
export function IncidentEdgeMarkers({ incidents, color, outlineColor }: IncidentEdgeMarkersProps) {
  const { current: map } = useMap()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  // Where the pointer is over the map, in pixels. The open tooltip is worked
  // out from this on every draw rather than from events on the bars: bars move
  // and merge as the map is dragged, and the tooltip should follow along
  // instead of closing and reopening.
  const [pointer, setPointer] = useState<[number, number] | null>(null)

  useEffect(() => {
    if (!map) return
    const container = map.getContainer()
    const onPointer = (event: PointerEvent) => {
      const { left, top } = container.getBoundingClientRect()
      setPointer([event.clientX - left, event.clientY - top])
    }
    // Lifting a finger also counts as leaving, but a tapped tooltip should
    // stay open until the next tap.
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') setPointer(null)
    }
    map.on('move', redraw)
    map.on('resize', redraw)
    container.addEventListener('pointermove', onPointer)
    container.addEventListener('pointerdown', onPointer)
    container.addEventListener('pointerleave', onLeave)
    return () => {
      map.off('move', redraw)
      map.off('resize', redraw)
      container.removeEventListener('pointermove', onPointer)
      container.removeEventListener('pointerdown', onPointer)
      container.removeEventListener('pointerleave', onLeave)
    }
  }, [map])

  if (!map) return null
  const { clientWidth: width, clientHeight: height } = map.getContainer()
  const markers = edgeMarkers(
    incidents.map(({ lng, lat, customersAffected }) => ({ ...map.project([lng, lat]), customersAffected })),
    { width, height },
  )
  if (markers.length === 0) return null

  // Draw just inside the border, so the full thickness is visible.
  const inset = EDGE_MARKER_THICKNESS / 2 + OUTLINE
  const inside = ([x, y]: [number, number]) =>
    `${Math.min(Math.max(x, inset), width - inset)},${Math.min(Math.max(y, inset), height - inset)}`

  const active = pointer && markerNear(markers, pointer, { width, height }, HIT_DISTANCE)

  return (
    <>
      <svg className={styles.overlay} width={width} height={height}>
        {markers.map((marker) => {
          const points = markerPoints(marker, { width, height }).map(inside).join(' ')
          return (
            <g key={marker.at} role="img" aria-label={describe(marker)}>
              <polyline points={points} stroke={outlineColor} strokeWidth={EDGE_MARKER_THICKNESS + 2 * OUTLINE} />
              <polyline points={points} stroke={color} strokeWidth={EDGE_MARKER_THICKNESS} />
            </g>
          )
        })}
      </svg>
      {active && <MarkerTooltip marker={active} width={width} height={height} />}
    </>
  )
}

function MarkerTooltip({ marker, width, height }: { marker: EdgeMarker; width: number; height: number }) {
  const [x, y] = pointOnEdge(marker.at, { width, height })
  return (
    <div
      className={styles.tooltip}
      aria-hidden="true"
      style={{
        left: Math.min(Math.max(x, TOOLTIP_INSET), width - TOOLTIP_INSET),
        top: Math.min(Math.max(y, TOOLTIP_INSET), height - TOOLTIP_INSET),
        // Shifting by its own size in proportion to how far across the map it
        // is keeps the tooltip inside the map along every edge.
        transform: `translate(${(-x / width) * 100}%, ${(-y / height) * 100}%)`,
      }}
    >
      {describe(marker)}
    </div>
  )
}
