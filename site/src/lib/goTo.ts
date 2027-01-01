// Reading what someone types or pastes to go to a time or an incident.
import type { Database } from 'sql.js'
import { countyLabel, formatChartMs, incidentSpan, queryIncidentHistory, reportAt } from './incidentHistory'
import { easternWallClockMs, type Moment } from './moments'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const ISO = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?/
// How the site shows times, e.g. "Sep 20, 2026, 4:05 PM EDT" or "Sep 20, 4:05 PM".
const SHOWN = /\b([a-z]{3})[a-z]*\.? (\d{1,2})(?:,? (\d{4}))?,?(?: at)? (\d{1,2}):(\d{2})\s?([ap])m\b(?:\s([a-z]{2,4})\b)?/i

// Null for a date or time that doesn't exist, which Date would roll over.
function wallClockMs(year: number, month: number, day: number, hour: number, minute: number): number | null {
  const date = new Date(year, month, day, hour, minute)
  const exists = date.getMonth() === month && date.getDate() === day && hour < 24 && minute < 60
  return exists ? date.getTime() : null
}

// The time in some pasted text, as a chart x value, or null if there isn't one.
// Takes times as the site shows them, ISO ones, and links to the site. They're
// Eastern unless they say otherwise. One without a year gets the year that
// puts it closest to nearMs.
export function parsePastedTime(text: string, nearMs: number): number | null {
  // A link's other times are its range. Some apps escape the colon.
  const source = text.includes('#/') ? (/[?&]t=([^&\s]+)/.exec(text)?.[1].replace(/%3A/gi, ':') ?? '') : text

  const iso = ISO.exec(source)
  if (iso) {
    const [matched, year, month, day, hour, minute, zone] = iso
    if (zone) {
      const instant = new Date(matched.replace(' ', 'T'))
      return Number.isNaN(instant.getTime()) ? null : easternWallClockMs(instant)
    }
    return wallClockMs(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
  }

  const shown = SHOWN.exec(source)
  if (!shown) return null
  const [, monthName, day, year, hour, minute, half, zone] = shown
  const month = MONTHS.indexOf(monthName.toLowerCase())
  const isOtherZone = zone !== undefined && /^(utc|gmt|[a-z]{1,3}t)$/i.test(zone) && !/^e[sd]?t$/i.test(zone)
  if (month === -1 || Number(hour) < 1 || Number(hour) > 12 || isOtherZone) return null
  const hour24 = (Number(hour) % 12) + (half.toLowerCase() === 'p' ? 12 : 0)
  const nearYear = new Date(nearMs).getFullYear()
  const years = year ? [Number(year)] : [nearYear - 1, nearYear, nearYear + 1]
  const candidates = years
    .map((each) => wallClockMs(each, month, Number(day), hour24, Number(minute)))
    .filter((ms) => ms !== null)
  return candidates.sort((a, b) => Math.abs(a - nearMs) - Math.abs(b - nearMs))[0] ?? null
}

// The ID in e.g. "1806185" or "Incident 1806185", or null.
export function parseIncidentId(text: string): number | null {
  const digits = /^\D*(\d{1,12})\D*$/.exec(text)?.[1]
  return digits === undefined ? null : Number(digits)
}

export interface FoundIncident {
  id: number
  // Where to go to see it: the selected moment if it's listed then, or else
  // the first one it was.
  index: number
  // When it was listed and where, e.g. "Sep 20, 2:10 PM to 6:45 PM, Montgomery County".
  summary: string
}

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

export function findIncident(db: Database, id: number, moments: Moment[], selectedIndex: number): FoundIncident | null {
  const history = queryIncidentHistory(db, id)
  const span = history && incidentSpan(history, moments)
  if (!history || !span) return null
  const first = moments[span.firstIndex].chartMs
  const last = moments[span.lastIndex].chartMs
  const sameDay = new Date(first).toDateString() === new Date(last).toDateString()
  const listed =
    span.goneIndex === null
      ? `Since ${formatChartMs(first)}`
      : first === last
        ? formatChartMs(first)
        : `${formatChartMs(first)} to ${sameDay ? TIME.format(last) : formatChartMs(last)}`
  return {
    id,
    index: reportAt(history, moments[selectedIndex].commitId) ? selectedIndex : span.firstIndex,
    summary: [listed, countyLabel(history)].filter(Boolean).join(', '),
  }
}
