/**
 * What was happening at one moment: where the incidents were and how big, with
 * the controls for changing the moment always in reach.
 *
 * The charts share the space beside the map, one at a time. On phones it's one
 * screen that doesn't scroll, with a tab for each view, so one finger can move
 * the map.
 */
import { lazy, Suspense, useMemo, useState } from 'react'
import { EstimateChart } from '../components/EstimateChart'
import { IncidentSizeDistribution } from '../components/IncidentSizeDistribution'
import { TimeBar } from '../components/TimeBar'
import { AXIS_EASE_SECONDS } from '../config'
import { UPDATE_INTERVAL_MS } from '../lib/dataGaps'
import { queryEstimateReports } from '../lib/estimates'
import type { MomentSelection } from '../lib/moments'
import { listedSizes, type Played } from '../lib/steadyAxis'
import type { TimeRange } from '../lib/timeRange'
import type { HistoryDbState } from '../lib/useHistoryDb'
import { usePlayback } from '../lib/usePlayback'
import { useCompactLayout } from '../lib/useMediaQuery'
import styles from './ExplorePage.module.css'

// MapLibre is most of the bundle's weight, so the map loads as its own chunk
// rather than holding up everything else.
const IncidentMap = lazy(() => import('../components/IncidentMap'))

// How far ahead to mark incidents that are about to leave AES's list: two
// updates.
const LEAVING_SOON_MS = 2 * UPDATE_INTERVAL_MS

type ChartView = 'sizes' | 'estimates'
type View = 'map' | ChartView

const VIEWS: { view: View; label: string }[] = [
  { view: 'map', label: 'Map' },
  { view: 'sizes', label: 'Sizes' },
  { view: 'estimates', label: 'Estimates' },
]

const CHARTS: { view: ChartView; label: string }[] = [
  { view: 'estimates', label: 'Estimated Restoration' },
  { view: 'sizes', label: 'Incident Sizes' },
]

interface ExplorePageProps extends MomentSelection {
  dbState: HistoryDbState
  // Null until there's data to have a range of.
  range: TimeRange | null
  extent: TimeRange | null
  onChangeRange: (range: TimeRange, index?: number) => void
  openIncidentId: number | null
  onOpenIncident: (id: number | null) => void
  // Opens an incident and selects a moment together.
  onGoToIncident: (id: number, index: number) => void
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
  onGoToIncident,
  shareHash,
  ...selection
}: ExplorePageProps) {
  const { moments, selectedIndex } = selection
  const compact = useCompactLayout()
  const playback = usePlayback(selection, range)
  const reports = useMemo(() => (dbState.status === 'ready' ? queryEstimateReports(dbState.db) : null), [dbState])
  const listed = useMemo(
    () => (dbState.status === 'ready' && reports ? listedSizes(dbState.db, reports, moments) : null),
    [dbState, reports, moments],
  )
  // By its times, since the range is a new object at each step.
  const { playing, msPerSecond, position } = playback
  const [start, end] = [range?.start, range?.end]
  const played = useMemo<Played | null>(
    () =>
      playing && start !== undefined && end !== undefined
        ? { start, end, easeMs: msPerSecond * AXIS_EASE_SECONDS, position }
        : null,
    [playing, start, end, msPerSecond, position],
  )
  // Estimates first: they change the most while playing.
  const [chart, setChart] = useState<ChartView>('estimates')
  // On phones, where the map shares its space with the charts.
  const [onMap, setOnMap] = useState(true)
  const tab: View = onMap ? 'map' : chart
  const openTab = (view: View) => {
    setOnMap(view === 'map')
    if (view !== 'map') setChart(view)
  }
  return (
    <>
      {compact && (
        <div className={styles.tabs} role="group" aria-label="View">
          {VIEWS.map(({ view, label }) => (
            <button key={view} type="button" aria-pressed={tab === view} onClick={() => openTab(view)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* The other tabs are only hidden, so the map keeps its place. */}
      <div className={styles.views}>
        <div className={styles.view} hidden={compact && tab !== 'map'}>
          <Suspense fallback={<p className={styles.loading}>Loading map…</p>}>
            <IncidentMap
              dbState={dbState}
              openIncidentId={openIncidentId}
              onOpenIncident={onOpenIncident}
              playing={playback.playing}
              // While playing, long enough to be seen: at least a second.
              markLeavingWithinMs={Math.max(LEAVING_SOON_MS, playback.playing ? playback.msPerSecond : 0)}
              {...selection}
            />
          </Suspense>
        </div>
        <div className={styles.charts} hidden={compact && onMap}>
          {!compact && (
            <div className={styles.chartTabs} role="group" aria-label="Chart">
              {CHARTS.map(({ view, label }) => (
                <button key={view} type="button" aria-pressed={chart === view} onClick={() => setChart(view)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className={styles.chart} hidden={chart !== 'estimates'}>
            <EstimateChart
              dbState={dbState}
              moments={moments}
              selectedIndex={selectedIndex}
              playing={playback.playing}
              reports={reports}
              listed={listed}
              played={played}
              titleInTab={!compact}
            />
          </div>
          <div className={styles.chart} hidden={chart !== 'sizes'}>
            <IncidentSizeDistribution
              dbState={dbState}
              moments={moments}
              selectedIndex={selectedIndex}
              listed={listed}
              played={played}
              titleInTab={!compact}
            />
          </div>
        </div>
      </div>
      {range && extent && (
        <TimeBar
          dbState={dbState}
          {...selection}
          range={range}
          extent={extent}
          onChangeRange={onChangeRange}
          onGoToIncident={(id, index) => {
            openTab('map')
            onGoToIncident(id, index)
          }}
          shareHash={shareHash}
          playing={playback.playing}
          onTogglePlay={playback.toggle}
          playhead={playback.playhead}
        />
      )}
    </>
  )
}
