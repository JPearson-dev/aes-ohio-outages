// A stretch of time for the time bar, as chart x values (see Moment.chartMs).
export interface TimeRange {
  start: number
  end: number
}

const DAY_MS = 24 * 60 * 60_000

// Coming to Explore without a range: a week either side of the selected time.
export const DEFAULT_SPAN_MS = 14 * DAY_MS

export const SPANS: { label: string; ms: number }[] = [
  { label: 'Day', ms: DAY_MS },
  { label: '3 days', ms: 3 * DAY_MS },
  { label: 'Week', ms: 7 * DAY_MS },
  { label: '2 weeks', ms: 14 * DAY_MS },
  { label: 'Month', ms: 30 * DAY_MS },
  { label: 'Year', ms: 365 * DAY_MS },
]

export const spanOf = ({ start, end }: TimeRange): number => end - start

// Moves a range to fit in the time we have data for, keeping its length if
// there's that much.
export function clampRange({ start, end }: TimeRange, extent: TimeRange): TimeRange {
  const span = end - start
  if (span >= spanOf(extent)) return extent
  const clampedStart = Math.min(Math.max(start, extent.start), extent.end - span)
  return { start: clampedStart, end: clampedStart + span }
}

export function rangeAround(center: number, span: number, extent: TimeRange): TimeRange {
  return clampRange({ start: center - span / 2, end: center + span / 2 }, extent)
}

// The range to show: the asked-for one, as long as the selected time is in it.
// Otherwise one of the same length around the selected time, so the cursor is
// never out of sight.
export function rangeShowing(range: TimeRange | null, selected: number, extent: TimeRange): TimeRange {
  if (!range) return rangeAround(selected, DEFAULT_SPAN_MS, extent)
  const clamped = clampRange(range, extent)
  if (selected >= clamped.start && selected <= clamped.end) return clamped
  return rangeAround(selected, spanOf(range), extent)
}

export interface TimePoint {
  ms: number
  value: number
}

// Points to draw for a range: the highest in each of the given number of equal
// steps, so a short spike shows even when many updates share a pixel. Includes
// a point past each end, where there is one, so the line reaches the edges.
export function peaksInRange(points: TimePoint[], { start, end }: TimeRange, steps: number): TimePoint[] {
  const peaks: TimePoint[] = []
  let before: TimePoint | null = null
  let lastStep = -1
  for (const point of points) {
    if (point.ms < start) {
      before = point
      continue
    }
    if (point.ms > end) {
      peaks.push(point)
      break
    }
    const step = Math.floor(((point.ms - start) / (end - start)) * steps)
    if (step !== lastStep) peaks.push(point)
    else if (point.value > peaks[peaks.length - 1].value) peaks[peaks.length - 1] = point
    lastStep = step
  }
  return before ? [before, ...peaks] : peaks
}

// SVG paths for a line through points, and the area under it.
export function linePaths(
  points: TimePoint[],
  { start, end }: TimeRange,
  highest: number,
  width: number,
  height: number,
): { line: string; area: string } {
  if (points.length === 0) return { line: '', area: '' }
  const x = (ms: number) => (((ms - start) / (end - start)) * width).toFixed(1)
  const y = (value: number) => (height - 1 - (value / highest) * (height - 4)).toFixed(1)
  const line = `M${points.map(({ ms, value }) => `${x(ms)},${y(value)}`).join('L')}`
  return { line, area: `${line}L${x(points[points.length - 1].ms)},${height}L${x(points[0].ms)},${height}Z` }
}

// Round times to label along a range: midnights, or every few hours for a
// short one, with no more than about max of them.
export function timeTicks({ start, end }: TimeRange, max: number): number[] {
  const hours = [1, 3, 6, 12].find((step) => (end - start) / (step * 60 * 60_000) <= max)
  const ticks: number[] = []
  const date = new Date(start)
  if (hours) {
    date.setHours(0, 0, 0, 0)
    for (; date.getTime() <= end; date.setHours(date.getHours() + hours)) {
      if (date.getTime() >= start) ticks.push(date.getTime())
    }
    return ticks
  }
  const days = Math.max(Math.ceil((end - start) / DAY_MS / max), 1)
  date.setHours(24, 0, 0, 0)
  for (; date.getTime() <= end; date.setDate(date.getDate() + days)) ticks.push(date.getTime())
  return ticks
}
