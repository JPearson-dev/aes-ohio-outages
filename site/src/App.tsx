import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { formatMinute, momentKeys, nearestMomentIndex, queryMoments, resolveMomentKey } from './lib/moments'
import { rangeForOutage, type Outage } from './lib/outages'
import { rangeShowing, type TimeRange } from './lib/timeRange'
import { useHistoryDb } from './lib/useHistoryDb'
import { formatHash, navigate, useViewState, type Page } from './lib/viewState'
import { AboutPage } from './pages/AboutPage'
import { ExplorePage } from './pages/ExplorePage'
import { OutagesPage } from './pages/OutagesPage'
import { OverviewPage } from './pages/OverviewPage'
import styles from './App.module.css'

const TITLES: Record<Page, string> = { overview: '', outages: 'Outages · ', explore: 'Explore · ', about: 'About · ' }

const linkRange = ({ start, end }: TimeRange) => ({ from: formatMinute(start), to: formatMinute(end) })

const outageHref = (outage: Outage) =>
  formatHash({
    page: 'explore',
    time: formatMinute(outage.peakMs),
    range: linkRange(rangeForOutage(outage)),
    incident: null,
  })

// Turns the view in the URL into props for its page. Pages and components
// don't read the URL themselves, so they can be rearranged freely.
function App() {
  const view = useViewState()
  const { page, time, range: linkedRange, incident } = view
  const dbState = useHistoryDb()
  const moments = useMemo(() => (dbState.status === 'ready' ? queryMoments(dbState.db) : []), [dbState])
  const keys = useMemo(() => momentKeys(moments), [moments])
  const latestIndex = moments.length - 1
  const selectedIndex = useMemo(
    () => (time === null ? latestIndex : resolveMomentKey(moments, keys, time)),
    [moments, keys, time, latestIndex],
  )

  // To whole minutes, like the ranges in links.
  const extent = useMemo<TimeRange | null>(() => {
    if (moments.length === 0) return null
    const minute = 60_000
    return {
      start: Math.floor(moments[0].chartMs / minute) * minute,
      end: Math.ceil(moments[moments.length - 1].chartMs / minute) * minute,
    }
  }, [moments])
  const selectedMs = moments[selectedIndex]?.chartMs
  const range = useMemo(() => {
    if (!extent || selectedMs === undefined) return null
    const linked = linkedRange && { start: new Date(linkedRange.from).getTime(), end: new Date(linkedRange.to).getTime() }
    return rangeShowing(linked, selectedMs, extent)
  }, [linkedRange, selectedMs, extent])
  // Keep it in the URL once it's been worked out, or a default range would
  // slide along with the cursor instead of the cursor moving along it.
  useEffect(() => {
    if (page === 'explore' && range) navigate({ range: linkRange(range) }, { replace: true })
  }, [page, range])

  const timeFor = useCallback((index: number) => (index === keys.length - 1 ? null : keys[index]), [keys])
  const onSelectIndex = useCallback((index: number) => navigate({ time: timeFor(index) }, { replace: true }), [timeFor])
  const onChangeRange = useCallback(
    (next: TimeRange, index?: number) =>
      navigate({ range: linkRange(next), ...(index !== undefined && { time: timeFor(index) }) }, { replace: true }),
    [timeFor],
  )
  const onSelectMs = useCallback(
    (chartMs: number) => onSelectIndex(nearestMomentIndex(moments, chartMs)),
    [moments, onSelectIndex],
  )
  const onOpenIncident = useCallback((id: number | null) => navigate({ incident: id }), [])
  const onGoToIncident = useCallback(
    (id: number, index: number) => navigate({ incident: id, time: timeFor(index) }),
    [timeFor],
  )

  const lastPage = useRef(page)
  useEffect(() => {
    document.title = `${TITLES[page]}AES Ohio Outage Tracker`
    if (lastPage.current !== page) window.scrollTo(0, 0)
    lastPage.current = page
  }, [page])

  const shared = { dbState, moments, selectedIndex, onSelectIndex }
  return (
    <main className={styles.app} data-page={page}>
      <Header view={view} />
      {page === 'outages' && (
        <OutagesPage dbState={dbState} moments={moments} hrefFor={outageHref} />
      )}
      {page === 'explore' && (
        <ExplorePage
          {...shared}
          range={range}
          extent={extent}
          onChangeRange={onChangeRange}
          openIncidentId={incident}
          onOpenIncident={onOpenIncident}
          onGoToIncident={onGoToIncident}
          shareHash={formatHash({ ...view, time: keys[selectedIndex] ?? time })}
        />
      )}
      {page === 'overview' && (
        <OverviewPage
          {...shared}
          onSelectMs={onSelectMs}
          exploreHref={formatHash({ ...view, page: 'explore' })}
          outageHrefFor={outageHref}
        />
      )}
      {page === 'about' && <AboutPage />}
      <Footer view={view} />
    </main>
  )
}

export default App
