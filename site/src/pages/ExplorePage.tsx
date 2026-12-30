/**
 * What was happening at one moment: where the incidents were and how big, with
 * the controls for changing the moment always in reach.
 */
import { lazy, Suspense } from 'react'
import { IncidentSizeDistribution } from '../components/IncidentSizeDistribution'
import { TimeBar } from '../components/TimeBar'
import type { MomentSelection } from '../lib/moments'
import type { TimeRange } from '../lib/timeRange'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './ExplorePage.module.css'

// MapLibre is most of the bundle's weight, so the map loads as its own chunk
// rather than holding up everything else.
const IncidentMap = lazy(() => import('../components/IncidentMap'))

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
  return (
    <>
      <div className={styles.views}>
        <Suspense fallback={<p className={styles.loading}>Loading map…</p>}>
          <IncidentMap
            dbState={dbState}
            openIncidentId={openIncidentId}
            onOpenIncident={onOpenIncident}
            {...selection}
          />
        </Suspense>
        <IncidentSizeDistribution dbState={dbState} moment={moments[selectedIndex]} />
      </div>
      {range && extent && (
        <TimeBar {...selection} range={range} extent={extent} onChangeRange={onChangeRange} shareHash={shareHash} />
      )}
    </>
  )
}
