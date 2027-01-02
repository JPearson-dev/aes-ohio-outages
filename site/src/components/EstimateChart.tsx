/**
 * When AES expected the incidents listed at the selected moment to be over,
 * and what happened to them.
 *
 * Only ever two lines, expected and actual, for customers or incidents:
 * showing another split at the same time would be too much to read.
 */
import { useMemo, useState } from 'react'
import {
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  TimeScale,
  Tooltip,
  type ChartDataset,
} from 'chart.js'
import 'chartjs-adapter-date-fns'
import { Line } from 'react-chartjs-2'
import { MIN_Y_MAX } from '../config'
import { dataGapBands } from '../lib/dataGapBands'
import { useDataGaps } from '../lib/dataGaps'
import { estimateOutlook, findChanges, queryEstimatesAt, type Amount, type EstimateReports, type Outlook } from '../lib/estimates'
import { hoverLine } from '../lib/hoverLine'
import { formatChartMs, formatDuration } from '../lib/incidentHistory'
import type { Moment } from '../lib/moments'
import { HEADROOM } from '../lib/sizeAxes'
import { axisEnd, smoothCeiling, type ListedSizes, type Played } from '../lib/steadyAxis'
import { movingAxis, useMovingAxes, type AxisEnd } from '../lib/useMovingAxes'
import type { HistoryDbState } from '../lib/useHistoryDb'
import { ChangeTable } from './ChangeTable'
import { InfoTooltip } from './InfoTooltip'
import { RadioGroup, SettingsPopover } from './SettingsPopover'
import styles from './EstimateChart.module.css'

ChartJS.register(Filler, LinearScale, LineElement, PointElement, TimeScale, Tooltip)

const LINE_COLOR = '#0072B2'
// In the key too; see the stylesheet.
const LATE_COLOR = 'rgb(230 159 0 / 55%)'
const PASSED_COLOR = 'rgb(128 128 128 / 55%)'
const NO_ESTIMATE_COLOR = 'rgb(128 128 128 / 22%)'

const PLUGINS = [dataGapBands, hoverLine]

const numberFormat = new Intl.NumberFormat('en-US')

const INFO = [
  {
    label: 'Expected',
    text: 'what would be left of the incidents listed at the selected time if all of AES Ohio\'s estimates were right. Those with no estimate, or one that had already passed, never drop off.',
  },
  {
    label: 'What happened',
    text: 'how many of the same incidents were still listed, from later updates. New incidents aren\'t counted. Leaving the list usually means power is back, but it can also mean being merged into another incident.',
  },
  {
    label: 'Past its estimate',
    text: 'still out after the estimate they had at the selected time. It sits on top of the expected line, so its top is higher than what happened when others ended early.',
  },
  {
    label: 'Vertical gray stripe',
    text: 'updates we\'re missing. What happened stays as it was in the last update before.',
  },
  {
    label: 'Changes',
    text: 'since the update before, as customers or incidents to match the chart. For grew and shrank, customers are the difference.',
  },
  {
    label: 'Accuracy',
    text: 'outside of big storms, about 8 in 10 incidents end before their first estimate. In storms, most have none.',
  },
]

type Metric = keyof Amount

interface OutlookChartProps {
  outlook: Outlook
  metric: Metric
  showLater: boolean
  // Where the y axis ends while playing. Null otherwise.
  movingEnd: AxisEnd | null
}

function OutlookChart({ outlook, metric, showLater, movingEnd }: OutlookChartProps) {
  const gaps = useDataGaps()
  const { points, noEstimate, alreadyPassed, endMs } = outlook
  const startMs = points[0].ms
  // What happened is only carried over from the last update there.
  const isMissing = (ms: number) => showLater && gaps.some((gap) => ms > gap.start && ms < gap.end)

  const line = (values: (number | null)[], style: Partial<ChartDataset<'line'>>): ChartDataset<'line', { x: number; y: number | null }[]> => ({
    data: values.map((y, i) => ({ x: points[i].ms, y })),
    // Each point's y holds until the next one.
    stepped: 'before',
    pointRadius: 0,
    pointHoverRadius: 0,
    borderWidth: 0,
    ...(style as object),
  })
  // What happened can go above where it started, if an incident grows.
  const highest = Math.max(
    ...points.map(({ expected, later }) =>
      Math.max(expected[metric], showLater && later ? Math.max(expected[metric] + later.late[metric], later.remaining[metric]) : 0),
    ),
  )
  const yEnd = () => (movingEnd ? Math.max(movingEnd(), highest) : axisEnd(highest, MIN_Y_MAX))
  const chart = useMovingAxes<'line', { x: number; y: number | null }[]>(movingEnd !== null, [yEnd])
  const passedTop = noEstimate[metric] + alreadyPassed[metric]
  // Bands fill down to the dataset before them, so the order matters.
  const datasets = [
    line(points.map(() => noEstimate[metric]), { fill: 'origin', backgroundColor: NO_ESTIMATE_COLOR }),
    line(points.map(() => passedTop), { fill: '-1', backgroundColor: PASSED_COLOR }),
    line(points.map(({ expected }) => expected[metric]), { borderColor: LINE_COLOR, borderWidth: 2, borderDash: [6, 4] }),
    ...(showLater
      ? [
          line(points.map(({ expected, later }) => later && expected[metric] + later.late[metric]), {
            fill: '-1',
            backgroundColor: LATE_COLOR,
          }),
          line(points.map(({ later }) => later && later.remaining[metric]), { borderColor: LINE_COLOR, borderWidth: 2.5 }),
        ]
      : []),
  ]

  return (
    <Line
      ref={chart}
      plugins={PLUGINS}
      data={{ datasets }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          // Every band under every line.
          filler: { drawTime: 'beforeDatasetsDraw', propagate: true },
          dataGaps: { gaps: showLater ? gaps : [] },
          tooltip: {
            displayColors: false,
            // One item, whose label lists everything: the bands' own values
            // are stacked, and the last line isn't always there.
            filter: (item) => item.datasetIndex === 2,
            callbacks: {
              title: (items) => {
                const { ms, later } = points[items[0].dataIndex]
                const time = ms === startMs ? formatChartMs(ms) : `${formatChartMs(ms)} (${formatDuration(ms - startMs)} later)`
                return later && isMissing(ms) ? [time, `Missing data since ${formatChartMs(later.updateMs)}`] : time
              },
              label: (item) => {
                const { ms, expected, later } = points[item.dataIndex]
                const count = (amount: Amount) => numberFormat.format(amount[metric])
                return [
                  `Expected: ${count(expected)}`,
                  ...(showLater && later && !isMissing(ms) ? [`What happened: ${count(later.remaining)}`, `Past its estimate: ${count(later.late)}`] : []),
                  `Estimate already passed: ${count(alreadyPassed)}`,
                  `No estimate: ${count(noEstimate)}`,
                ]
              },
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            min: startMs,
            max: endMs,
            time: { unit: 'hour', displayFormats: { hour: 'h a' } },
            ticks: { maxRotation: 0, minRotation: 0 },
          },
          y: {
            type: 'linear',
            beginAtZero: true,
            ...movingAxis(yEnd),
            title: { display: true, text: metric === 'incidents' ? 'Incidents still out' : 'Customers still out' },
            ticks: { precision: 0 },
          },
        },
      }}
    />
  )
}

interface EstimateChartProps {
  dbState: HistoryDbState
  moments: Moment[]
  selectedIndex: number
  playing: boolean
  // Null until the db has loaded.
  reports: EstimateReports | null
  // For each moment.
  listed: ListedSizes[] | null
  // Null when not playing.
  played: Played | null
  // Whether a tab outside already shows the title.
  titleInTab: boolean
}

export function EstimateChart({
  dbState,
  moments,
  selectedIndex,
  playing,
  reports,
  listed,
  played,
  titleInTab,
}: EstimateChartProps) {
  const [metric, setMetric] = useState<Metric>('customers')
  const [showLater, setShowLater] = useState(true)

  const moment = moments[selectedIndex] as Moment | undefined
  const outlook = useMemo(
    () =>
      dbState.status === 'ready' && reports && moment
        ? estimateOutlook(queryEstimatesAt(dbState.db, reports, moment.commitId), moments, selectedIndex)
        : null,
    [dbState, reports, moment, moments, selectedIndex],
  )
  const changes = useMemo(
    () => (dbState.status === 'ready' && reports ? findChanges(dbState.db, reports, moments) : new Map()),
    [dbState, reports, moments],
  )

  // For the whole range at once, until it or the settings change.
  const ceiling = useMemo(() => {
    if (!played || !listed) return null
    const totalAt = (index: number) => (metric === 'incidents' ? listed[index].sizes.length : listed[index].customers)
    return smoothCeiling(moments, played, (index) => totalAt(index) * HEADROOM, MIN_Y_MAX)
  }, [played, listed, metric, moments])
  const movingEnd = ceiling && played && moment ? () => ceiling(played.position.current ?? moment.chartMs) : null

  if (dbState.status === 'loading') {
    return <p className={styles.status}>Loading estimates…</p>
  }

  if (dbState.status === 'error') {
    return <p className={styles.status}>Couldn't load estimates: {dbState.message}</p>
  }

  if (!outlook) {
    return <p className={styles.status}>No estimates yet.</p>
  }

  const { total, noEstimate, points } = outlook
  const noun = total[metric] === 1 ? metric.slice(0, -1) : metric
  return (
    <div className={styles.wrap}>
      <div className={styles.heading} data-title-in-tab={titleInTab}>
        <h2>Estimated Restoration</h2>
        <div className={styles.controls}>
          <SettingsPopover>
            <RadioGroup
              label="Measured value"
              name="estimate-metric"
              value={metric}
              choices={[
                { value: 'customers', label: 'Customers affected' },
                { value: 'incidents', label: 'Incident count' },
              ]}
              onChange={setMetric}
            />
            <RadioGroup
              label="What happened"
              name="estimate-later"
              value={showLater ? 'show' : 'hide'}
              choices={[
                { value: 'show', label: 'Show' },
                { value: 'hide', label: 'Hide' },
              ]}
              onChange={(choice) => setShowLater(choice === 'show')}
            />
          </SettingsPopover>
          <div className={styles.info}>
            <InfoTooltip text={INFO} />
          </div>
        </div>
      </div>

      <div className={styles.summary}>
        <p>
          {total.incidents === 0
            ? 'No incidents listed.'
            : `${numberFormat.format(noEstimate[metric])} of ${numberFormat.format(total[metric])} ${noun} without an estimate`}
        </p>
        <ChangeTable changes={changes} selectedIndex={selectedIndex} playing={playing} metric={metric} />
      </div>

      <ul className={styles.key}>
        <li data-mark="expected">Expected</li>
        {showLater && (
          <>
            <li data-mark="happened" data-absent={!points[0].later}>
              What happened
            </li>
            <li data-mark="late" data-absent={!points[0].later}>
              Past its estimate
            </li>
          </>
        )}
        <li data-mark="passed">Estimate already passed</li>
        <li data-mark="none">No estimate</li>
      </ul>

      <div className={styles.chartWrap}>
        <OutlookChart outlook={outlook} metric={metric} showLater={showLater} movingEnd={movingEnd} />
      </div>
    </div>
  )
}
