import { useEffect, useRef } from 'react'
import type { Chart, ChartType, Scale, Tick } from 'chart.js'

// Where an axis ends right now. Read each time the chart is drawn.
export type AxisEnd = () => number

// Chart.js also puts a tick at the very end, wherever that is. While the axis
// moves, its label would keep changing and run into the one before it.
export function evenTicks(ticks: Tick[], end: number): Tick[] {
  const shown = ticks.filter(({ value }) => value <= end)
  if (shown.length < 4) return shown
  const [a, b, c] = shown.slice(-3).map(({ value }) => value)
  return Math.abs(c - b - (b - a)) > 1e-6 * (b - a) ? shown.slice(0, -1) : shown
}

// Options for an axis that ends exactly there, rather than at a tick.
export function movingAxis(end: AxisEnd) {
  return {
    bounds: 'data',
    afterDataLimits: (axis: Scale) => {
      axis.max = end()
    },
    afterBuildTicks: (axis: Scale) => {
      axis.ticks = evenTicks(axis.ticks, axis.max)
    },
  } as const
}

// Smaller changes can't be seen.
const MIN_CHANGE = 0.002

// Redraws a chart as its axes move, which is every frame, not just when there's
// new data. Returns a ref for the chart.
export function useMovingAxes<T extends ChartType, D>(playing: boolean, ends: AxisEnd[]) {
  const chart = useRef<Chart<T, D>>(null)
  const latest = useRef(ends)
  const drawn = useRef<number[]>([])
  useEffect(() => {
    latest.current = ends
  })
  useEffect(() => {
    if (!playing) return
    const clock = { frame: 0 }
    const onFrame = () => {
      // Not in a tab that isn't open.
      if (chart.current?.canvas?.offsetParent) {
        const now = latest.current.map((end) => end())
        if (now.some((end, i) => !(Math.abs(end / drawn.current[i] - 1) < MIN_CHANGE))) {
          drawn.current = now
          chart.current.update('none')
        }
      }
      clock.frame = requestAnimationFrame(onFrame)
    }
    clock.frame = requestAnimationFrame(onFrame)
    return () => cancelAnimationFrame(clock.frame)
  }, [playing])
  return chart
}
