/**
 * How outages have changed over all the time we have. Clicking either kind of
 * chart picks a time, which the Explore page has the details of.
 */
import { HeartbeatChart } from '../components/HeartbeatChart'
import { MomentSummary } from '../components/MomentSummary'
import { SizeBucketCharts } from '../components/SizeBucketCharts'
import { OutageKey } from '../components/OutageKey'
import { SHOW_OUTAGE_BANDS } from '../config'
import type { MomentSelection } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'

interface OverviewPageProps extends MomentSelection {
  dbState: HistoryDbState
  onSelectMs: (chartMs: number) => void
  exploreHref: string
}

export function OverviewPage({ dbState, moments, selectedIndex, onSelectMs, exploreHref }: OverviewPageProps) {
  const selectedMs = moments[selectedIndex]?.chartMs
  const onSelect = moments.length > 0 ? onSelectMs : undefined
  return (
    <>
      <h2>Outages over time</h2>
      <HeartbeatChart selectedMs={selectedMs} onSelect={onSelect} />
      {SHOW_OUTAGE_BANDS && <OutageKey />}
      <MomentSummary
        dbState={dbState}
        moment={moments[selectedIndex]}
        isLatest={selectedIndex === moments.length - 1}
        exploreHref={exploreHref}
      />
      <SizeBucketCharts selectedMs={selectedMs} onSelect={onSelect} />
    </>
  )
}
