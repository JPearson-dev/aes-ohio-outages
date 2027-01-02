import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Just enough of a browser: the module reads the URL as it loads.
const replaceState = vi.fn()
const pushState = vi.fn()
const events = new EventTarget()
const location = { hash: '' }
vi.stubGlobal('window', {
  location,
  history: { replaceState, pushState },
  addEventListener: events.addEventListener.bind(events),
})
const { formatHash, navigate, parseHash } = await import('./viewState')

describe('parseHash and formatHash', () => {
  it('round-trip', () => {
    for (const hash of [
      '#/',
      '#/?t=2026-09-06T18:35',
      '#/outages',
      '#/about',
      '#/explore',
      '#/explore?t=2026-11-01T01:05.2&incident=1806185',
      '#/explore?t=2026-09-06T18:35&from=2026-09-05T00:00&to=2026-09-08T00:00&incident=1806185',
    ]) {
      expect(formatHash(parseHash(hash))).toBe(hash)
    }
  })

  it('fall back to defaults for anything missing or malformed', () => {
    const overview = { page: 'overview', time: null, range: null, incident: null }
    expect(parseHash('')).toEqual(overview)
    expect(parseHash('#/nowhere?t=soon')).toEqual(overview)
    expect(parseHash('#/explore?t=2026-99-99T00:00&incident=1e9')).toEqual({ ...overview, page: 'explore' })
  })

  it('accept an escaped time, as some apps rewrite links', () => {
    expect(parseHash('#/explore?t=2026-09-06T18%3A35').time).toBe('2026-09-06T18:35')
  })

  it('leave incidents off the overview', () => {
    expect(parseHash('#/?incident=5').incident).toBeNull()
    expect(formatHash({ page: 'overview', time: null, range: null, incident: 5 })).toBe('#/')
  })

  it('ignore half a range, or a backward one', () => {
    expect(parseHash('#/explore?from=2026-09-05T00:00').range).toBeNull()
    expect(parseHash('#/explore?from=2026-09-05T00:00&to=2026-09-04T00:00').range).toBeNull()
  })
})

describe('navigate', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    location.hash = '#/explore'
    events.dispatchEvent(new Event('popstate'))
    replaceState.mockClear()
    pushState.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('waits for a pause in replacements, then writes the last one', () => {
    navigate({ time: '2026-09-06T18:35' }, { replace: true })
    navigate({ time: '2026-09-06T18:50' }, { replace: true })
    expect(replaceState).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(replaceState.mock.calls).toEqual([[null, '', '#/explore?t=2026-09-06T18:50']])
  })

  it('writes a waiting replacement before adding a step, so going back returns to it', () => {
    navigate({ time: '2026-09-06T18:35' }, { replace: true })
    navigate({ incident: 7 })
    expect(replaceState.mock.calls[0][2]).toBe('#/explore?t=2026-09-06T18:35')
    expect(pushState.mock.calls[0][2]).toBe('#/explore?t=2026-09-06T18:35&incident=7')
    vi.runAllTimers()
    expect(replaceState).toHaveBeenCalledTimes(1)
  })

  it("adds no step when nothing changes", () => {
    navigate({ incident: null })
    expect(pushState).not.toHaveBeenCalled()
  })
})
