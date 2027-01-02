/**
 * How outages have changed over all the time we have. Clicking either kind of
 * chart picks a time, which the Explore page has the details of.
 */
import { CurrentOutage } from '../components/CurrentOutage'
import { HeartbeatChart } from '../components/HeartbeatChart'
import { MomentSummary } from '../components/MomentSummary'
import { SizeBucketCharts } from '../components/SizeBucketCharts'
import type { MomentSelection } from '../lib/moments'
import type { Outage } from '../lib/outages'
import type { HistoryDbState } from '../lib/useHistoryDb'

interface OverviewPageProps extends MomentSelection {
  dbState: HistoryDbState
  onSelectMs: (chartMs: number) => void
  exploreHref: string
  outageHrefFor: (outage: Outage) => string
}

export function OverviewPage({ dbState, moments, selectedIndex, onSelectMs, exploreHref, outageHrefFor }: OverviewPageProps) {
  const selectedMs = moments[selectedIndex]?.chartMs
  const onSelect = moments.length > 0 ? onSelectMs : undefined
  return (
    <>
      <CurrentOutage dbState={dbState} moments={moments} hrefFor={outageHrefFor} />
      <h2>Outages Over Time</h2>
      <HeartbeatChart selectedMs={selectedMs} onSelect={onSelect} />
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
