/**
 * What was happening at one moment: where the incidents were and how big, with
 * the controls for changing the moment always in reach.
 *
 * On phones it's one screen that doesn't scroll, with a tab for each view, so
 * one finger can move the map.
 */
import { lazy, Suspense, useState } from 'react'
import { IncidentSizeDistribution } from '../components/IncidentSizeDistribution'
import { TimeBar } from '../components/TimeBar'
import type { MomentSelection } from '../lib/moments'
import type { TimeRange } from '../lib/timeRange'
import type { HistoryDbState } from '../lib/useHistoryDb'
import { useCompactLayout } from '../lib/useMediaQuery'
import styles from './ExplorePage.module.css'

// MapLibre is most of the bundle's weight, so the map loads as its own chunk
// rather than holding up everything else.
const IncidentMap = lazy(() => import('../components/IncidentMap'))

type View = 'map' | 'sizes'

const VIEWS: { view: View; label: string }[] = [
  { view: 'map', label: 'Map' },
  { view: 'sizes', label: 'Sizes' },
]

interface ExplorePageProps extends MomentSelection {
  dbState: HistoryDbState
  // Null until there's data to have a range of.
  range: TimeRange | null
  extent: TimeRange | null
  onChangeRange: (range: TimeRange, index?: number) => void
  openIncidentId: number | null
  onOpenIncident: (id: number | null) => void
  // Link to exactly what's on screen.
  shareHash: string
}

export function ExplorePage({
  dbState,
  range,
  extent,
  onChangeRange,
  openIncidentId,
  onOpenIncident,
  shareHash,
  ...selection
}: ExplorePageProps) {
  const { moments, selectedIndex } = selection
  const compact = useCompactLayout()
  const [tab, setTab] = useState<View>('map')
  return (
    <>
      {compact && (
        <div className={styles.tabs} role="group" aria-label="View">
          {VIEWS.map(({ view, label }) => (
            <button key={view} type="button" aria-pressed={tab === view} onClick={() => setTab(view)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* The other tab is only hidden, so the map keeps its place. */}
      <div className={styles.views}>
        <div className={styles.view} hidden={compact && tab !== 'map'}>
          <Suspense fallback={<p className={styles.loading}>Loading map…</p>}>
            <IncidentMap
              dbState={dbState}
              openIncidentId={openIncidentId}
              onOpenIncident={onOpenIncident}
              {...selection}
            />
          </Suspense>
        </div>
        <div className={styles.view} hidden={compact && tab !== 'sizes'}>
          <IncidentSizeDistribution dbState={dbState} moment={moments[selectedIndex]} />
        </div>
      </div>
      {range && extent && (
        <TimeBar {...selection} range={range} extent={extent} onChangeRange={onChangeRange} shareHash={shareHash} />
      )}
    </>
  )
}
