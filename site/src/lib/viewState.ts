/**
 * What the page is showing, kept in the URL so that reloading, sharing and the
 * back button all work: #/explore?t=2026-09-06T18:35&incident=1806185
 *
 * After the hash because GitHub Pages can only serve the one page. Holds
 * times and incident ids, never commit ids or indexes: those can change when
 * the history db is rebuilt.
 */
import { useSyncExternalStore } from 'react'

const PATHS = { overview: '/', outages: '/outages', explore: '/explore', about: '/about' }

export type Page = keyof typeof PATHS

export interface ViewState {
  page: Page
  // The selected moment, as its key (see momentKeys), or null for the latest,
  // whatever that is when the page is opened.
  time: string | null
  // The time bar's range, to the minute, or null for the default around the
  // selected moment. Only the Explore page has one.
  range: { from: string; to: string } | null
  // The incident open in the side panel. Only the Explore page has one.
  incident: number | null
}

const TIME = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(\.\d+)?$/

function parseMinute(time: string | null): number | null {
  const minute = time?.match(TIME)?.[1]
  const ms = minute ? new Date(minute).getTime() : NaN
  return Number.isNaN(ms) ? null : ms
}

// Anything missing or malformed falls back to its default, rather than leaving
// a mistyped link with a broken page.
export function parseHash(hash: string): ViewState {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const params = new URLSearchParams(query)
  const page = (Object.keys(PATHS) as Page[]).find((each) => PATHS[each] === path) ?? 'overview'
  const time = params.get('t')
  const [from, to] = [params.get('from'), params.get('to')]
  const [fromMs, toMs] = [parseMinute(from), parseMinute(to)]
  const incident = params.get('incident')
  return {
    page,
    time: parseMinute(time) === null ? null : time,
    range: page === 'explore' && from && to && fromMs !== null && toMs !== null && fromMs < toMs ? { from, to } : null,
    incident: page === 'explore' && incident && /^\d+$/.test(incident) ? Number(incident) : null,
  }
}

export function formatHash({ page, time, range, incident }: ViewState): string {
  // Not URLSearchParams, which would escape the colon in the time.
  const params = [
    time !== null && `t=${time}`,
    page === 'explore' && range !== null && `from=${range.from}&to=${range.to}`,
    page === 'explore' && incident !== null && `incident=${incident}`,
  ].filter(Boolean)
  return `#${PATHS[page]}${params.length > 0 ? `?${params.join('&')}` : ''}`
}

// Dragging a scrub bar changes the time many times a second, and browsers
// limit how often the URL can change (Safari throws an error), so replacing
// the URL waits for a pause. The page itself updates right away.
// Long enough that playing through time can't reach the limit either.
const REPLACE_DELAY_MS = 500

let current = parseHash(window.location.hash)
let pendingReplace: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function cancelReplace() {
  if (pendingReplace !== null) clearTimeout(pendingReplace)
  pendingReplace = null
}

function writeReplace() {
  if (pendingReplace === null) return
  cancelReplace()
  window.history.replaceState(null, '', formatHash(current))
}

function setCurrent(next: ViewState) {
  current = next
  listeners.forEach((listener) => listener())
}

// Links, the back button, and edits to the address bar.
window.addEventListener('popstate', () => {
  cancelReplace()
  setCurrent(parseHash(window.location.hash))
})
window.addEventListener('pagehide', writeReplace)

// Changes part of the view. By default that's a step the back button undoes;
// with replace, it isn't.
export function navigate(change: Partial<ViewState>, { replace = false } = {}) {
  const next = { ...current, ...change }
  if (formatHash(next) === formatHash(current)) return
  if (replace) {
    setCurrent(next)
    cancelReplace()
    pendingReplace = setTimeout(writeReplace, REPLACE_DELAY_MS)
  } else {
    // So that going back returns to the time last shown, not an earlier one.
    writeReplace()
    window.history.pushState(null, '', formatHash(next))
    setCurrent(next)
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useViewState(): ViewState {
  return useSyncExternalStore(subscribe, () => current)
}
