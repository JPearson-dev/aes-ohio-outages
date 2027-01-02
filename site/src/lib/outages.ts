import { OUTAGE_RULES } from '../config'
import type { TimePoint, TimeRange } from './timeRange'
import { UPDATE_INTERVAL_MS } from './dataGaps'

const HOUR_MS = 60 * 60_000

// A stretch of time when many customers were out, whether from one cause or
// several: it's found from the total alone.
export interface Outage extends TimeRange {
  peak: number
  peakMs: number
  // Customers out multiplied by how long, estimated across missing updates.
  customerHours: number
  // By customer-hours, so 'smaller' can still be long or have a high peak.
  kind: 'major' | 'smaller'
  // Whether we have the updates just before and after it. If not, it may have
  // started earlier or ended later than this.
  startKnown: boolean
  endKnown: boolean
  // Whether it lasts to the end of the data, so it isn't known to be over.
  ongoing: boolean
}

// Finds outages in customers affected over time. One lasts while the total is
// at least OUTAGE_RULES.low, and counts if it reaches minPeak. If a new spike
// hits before it's over, that's a new outage (see splitAtSpikes).
export function findOutages(points: TimePoint[]): Outage[] {
  const outages: Outage[] = []
  for (let i = 0; i < points.length; i++) {
    if (points[i].value < OUTAGE_RULES.low) continue
    const first = i
    while (i + 1 < points.length && points[i + 1].value >= OUTAGE_RULES.low) i++
    for (const [from, to] of splitAtSpikes(points, first, i)) {
      const outage = describe(points, from, to)
      if (outage.peak >= OUTAGE_RULES.minPeak) outages.push(outage)
    }
  }
  return outages
}

// Splits points[first..last] at the low before each new large spike: a rise of
// at least minPeak, once the total has halved from its peak. Without needing
// it to halve, an outage growing in steps would be cut up.
function splitAtSpikes(points: TimePoint[], first: number, last: number): [number, number][] {
  const parts: [number, number][] = []
  let start = first
  let peak = points[first].value
  let low = first
  for (let i = first + 1; i <= last; i++) {
    const { value } = points[i]
    if (points[low].value <= peak / 2 && value - points[low].value >= OUTAGE_RULES.minPeak && peak >= OUTAGE_RULES.minPeak) {
      parts.push([start, low])
      start = low
      peak = value
      low = i
    } else if (value > peak) {
      peak = value
      low = i
    } else if (value <= points[low].value) {
      low = i
    }
  }
  parts.push([start, last])
  return parts
}

function describe(points: TimePoint[], first: number, last: number): Outage {
  const start = points[first].ms
  const end = points[last].ms
  let top = points[first]
  let customerHours = 0
  for (let i = first + 1; i <= last; i++) {
    if (points[i].value > top.value) top = points[i]
    customerHours += (((points[i].value + points[i - 1].value) / 2) * (points[i].ms - points[i - 1].ms)) / HOUR_MS
  }
  const adjoins = (a: number, b: number) =>
    a >= 0 && b < points.length && points[b].ms - points[a].ms <= 1.5 * UPDATE_INTERVAL_MS
  return {
    start,
    end,
    peak: top.value,
    peakMs: top.ms,
    customerHours,
    kind: customerHours >= OUTAGE_RULES.majorCustomerHours ? 'major' : 'smaller',
    startKnown: adjoins(first - 1, first),
    endKnown: adjoins(last, last + 1),
    ongoing: last === points.length - 1,
  }
}

// The time to show for an outage: all of it, with some before and after.
export function rangeForOutage({ start, end }: Outage): TimeRange {
  const margin = Math.max((end - start) * 0.1, HOUR_MS)
  return { start: start - margin, end: end + margin }
}
