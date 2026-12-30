import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { momentKeys, nearestMomentIndex, queryMoments, resolveMomentKey } from './lib/moments'
import { useHistoryDb } from './lib/useHistoryDb'
import { formatHash, navigate, useViewState } from './lib/viewState'
import { ExplorePage } from './pages/ExplorePage'
import { OverviewPage } from './pages/OverviewPage'
import styles from './App.module.css'

// Turns the view in the URL into props for its page. Pages and components
// don't read the URL themselves, so they can be rearranged freely.
function App() {
  const view = useViewState()
  const { page, time, incident } = view
  const dbState = useHistoryDb()
  const moments = useMemo(() => (dbState.status === 'ready' ? queryMoments(dbState.db) : []), [dbState])
  const keys = useMemo(() => momentKeys(moments), [moments])
  const latestIndex = moments.length - 1
  const selectedIndex = useMemo(
    () => (time === null ? latestIndex : resolveMomentKey(moments, keys, time)),
    [moments, keys, time, latestIndex],
  )

  const onSelectIndex = useCallback(
    (index: number) => navigate({ time: index === keys.length - 1 ? null : keys[index] }, { replace: true }),
    [keys],
  )
  const onSelectMs = useCallback(
    (chartMs: number) => onSelectIndex(nearestMomentIndex(moments, chartMs)),
    [moments, onSelectIndex],
  )
  const onOpenIncident = useCallback((id: number | null) => navigate({ incident: id }), [])

  const lastPage = useRef(page)
  useEffect(() => {
    document.title = `${page === 'explore' ? 'Explore · ' : ''}AES Ohio Outage Tracker`
    if (lastPage.current !== page) window.scrollTo(0, 0)
    lastPage.current = page
  }, [page])

  const shared = { dbState, moments, selectedIndex, onSelectIndex, onSelectMs }
  return (
    <main className={styles.app} data-page={page}>
      <Header view={view} />
      {page === 'explore' ? (
        <ExplorePage
          {...shared}
          openIncidentId={incident}
          onOpenIncident={onOpenIncident}
          shareHash={formatHash({ ...view, time: keys[selectedIndex] ?? time })}
        />
      ) : (
        <OverviewPage {...shared} exploreHref={formatHash({ ...view, page: 'explore' })} />
      )}
      <Footer />
    </main>
  )
}

export default App
