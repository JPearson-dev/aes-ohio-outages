/**
 * What was happening at one moment: where the incidents were and how big, with
 * the controls for changing the moment always in reach.
 *
 * The heartbeat chart is here only until there's a time bar that can move
 * further than one update at a time.
 */
import { lazy, Suspense } from 'react'
import { CopyLinkButton } from '../components/CopyLinkButton'
import { HeartbeatChart } from '../components/HeartbeatChart'
import { IncidentSizeDistribution } from '../components/IncidentSizeDistribution'
import { MomentStepper } from '../components/MomentStepper'
import type { MomentSelection } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './ExplorePage.module.css'

// MapLibre is most of the bundle's weight, so the map loads as its own chunk
// rather than holding up everything else.
const IncidentMap = lazy(() => import('../components/IncidentMap'))

interface ExplorePageProps extends MomentSelection {
  dbState: HistoryDbState
  onSelectMs: (chartMs: number) => void
  openIncidentId: number | null
  onOpenIncident: (id: number | null) => void
  // Link to exactly what's on screen.
  shareHash: string
}

export function ExplorePage({
  dbState,
  onSelectMs,
  openIncidentId,
  onOpenIncident,
  shareHash,
  ...selection
}: ExplorePageProps) {
  const { moments, selectedIndex } = selection
  return (
    <>
      <HeartbeatChart
        selectedMs={moments[selectedIndex]?.chartMs}
        onSelect={moments.length > 0 ? onSelectMs : undefined}
      />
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
      {moments.length > 0 && (
        <div className={styles.timeBar}>
          <MomentStepper {...selection} />
          <CopyLinkButton hash={shareHash} />
        </div>
      )}
    </>
  )
}
