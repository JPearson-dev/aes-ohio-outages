/**
 * * Chart configuration
 *   * Moment in time
 *     * Defaults to most recent data
 *     * Passed the moment to show
 *     * In the future, might support time ranges
 *   * Y-axis: customers vs incidents
 *   * Cummulative vs bar chart for x-axis
 *   * Linear vs log x-axis
 *   * No toggle for linear vs log for y-axis
 */
import { useMemo, useState } from 'react'
import {
  Chart as ChartJS,
  BarElement,
  LinearScale,
  LineElement,
  LogarithmicScale,
  PointElement,
  Tooltip,
} from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { MIN_SIZE_MAX, MIN_Y_MAX } from '../config'
import type { Moment } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'
import {
  cumulativePoints,
  linearBuckets,
  linearBucketWidth,
  logBuckets,
  queryCustomersAffectedAt,
  tallestBucket,
  type CumulativePoint,
  type SizeDistributionBucket,
} from '../lib/sizeDistribution'
import { bucketsFor, sizeAxes } from '../lib/sizeAxes'
import { axisEnd, roundStep, type ListedSizes, type Played } from '../lib/steadyAxis'
import { evenTicks, movingAxis, useMovingAxes, type AxisEnd } from '../lib/useMovingAxes'
import { InfoTooltip } from './InfoTooltip'
import { DistributionSettings, type DistributionMetric, type DistributionOptions } from './DistributionSettings'
import styles from './IncidentSizeDistribution.module.css'

ChartJS.register(BarElement, LinearScale, LineElement, LogarithmicScale, PointElement, Tooltip)

const COLOR = '#0072B2'

const numberFormat = new Intl.NumberFormat('en-US')

function bucketLabel(bucket: SizeDistributionBucket): string {
  return bucket.start === bucket.end ? `${bucket.start}` : `${bucket.start}–${bucket.end}`
}

function customersNoun(count: number): string {
  return count === 1 ? 'customer' : 'customers'
}

function metricLabel(metric: DistributionMetric, value: number): string {
  return metric === 'incidents'
    ? `${value} incident${value === 1 ? '' : 's'}`
    : `${value} total ${customersNoun(value)} affected`
}

function yAxisTitle(metric: DistributionMetric): string {
  return metric === 'incidents' ? 'Incident count' : 'Total customers affected'
}

const yAxis = (metric: DistributionMetric, end: AxisEnd) =>
  ({
    type: 'linear',
    beginAtZero: true,
    ...movingAxis(end),
    title: { display: true, text: yAxisTitle(metric) },
    // Both metrics are always whole numbers - without this, Chart.js's "nice
    // round number" tick algorithm can land on fractional ticks (0.5, 1.5,
    // ...) when the max value is low.
    ticks: { precision: 0 },
  }) as const

const X_AXIS_TITLE = { display: true, text: 'Customers affected per incident' }

// Chart.js's default rotates labels up to 50deg to cram all of them in -
// forcing 0 instead makes it fall back to skipping labels (autoSkip, on by
// default) once they no longer fit horizontally, rather than ever slanting
// them.
const FLAT_TICKS = { maxRotation: 0, minRotation: 0 }

// A log axis crowds toward each power of ten, so only some get a label.
function logTickLabel(value: number): string {
  const leading = value / 10 ** Math.floor(Math.log10(value) + 1e-9)
  return [1, 2, 3, 5].some((digit) => Math.abs(leading - digit) < 1e-6) ? numberFormat.format(value) : ''
}

// Room for a label like "1751–1800", in pixels.
const BUCKET_LABEL_WIDTH = 70

interface BarDistributionProps {
  buckets: SizeDistributionBucket[]
  metric: DistributionMetric
  playing: boolean
  // In buckets, and can be part of the way through one.
  xEnd: AxisEnd
  yEnd: AxisEnd
}

// For the bar chart, a log x axis means log-width buckets (see logBuckets) shown as
// equal-width bars, not a numeric log scale - bars on a numeric log axis would
// just be very thin at the large end. The axis counts buckets, rather than
// being a category axis, so that it can end partway through one as it moves.
function BarDistribution({ buckets, metric, playing, xEnd, yEnd }: BarDistributionProps) {
  const chart = useMovingAxes<'bar', { x: number; y: number }[]>(playing, [xEnd, yEnd])
  return (
    <Bar
      ref={chart}
      data={{
        datasets: [
          {
            label: metric === 'incidents' ? 'Incidents' : 'Customers affected',
            data: buckets.map((b, x) => ({ x, y: metric === 'incidents' ? b.count : b.customersTotal })),
            backgroundColor: COLOR,
          },
        ],
      }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              // Default title/label ("50" / "Incidents: 1") reads like a
              // count of something called "50", not a customer-count bucket
              // - spell out what the number and count mean.
              title: (items) => {
                const bucket = buckets[items[0].dataIndex]
                return `${bucketLabel(bucket)} ${customersNoun(bucket.end)} affected per incident`
              },
              label: (item) => metricLabel(metric, item.parsed.y ?? 0),
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            offset: false,
            title: X_AXIS_TITLE,
            grid: { display: false },
            min: -0.5,
            ...movingAxis(() => xEnd() - 0.5),
            // Always counted from the first, so they stay with their bars.
            afterBuildTicks: (axis) => {
              const count = axis.max + 0.5
              const every = roundStep(Math.ceil((count * BUCKET_LABEL_WIDTH) / axis.chart.width))
              axis.ticks = []
              for (let value = 0; value < Math.min(count, buckets.length); value += every) axis.ticks.push({ value })
            },
            ticks: { ...FLAT_TICKS, autoSkip: false, callback: (value) => bucketLabel(buckets[Number(value)]) },
          },
          y: yAxis(metric, yEnd),
        },
      }}
    />
  )
}

function CumulativeDistribution({
  points,
  metric,
  logX,
  lastSize,
  playing,
  xEnd,
  yEnd,
}: {
  points: CumulativePoint[]
  metric: DistributionMetric
  logX: boolean
  // At least where the x axis ends.
  lastSize: number
  playing: boolean
  xEnd: AxisEnd
  yEnd: AxisEnd
}) {
  const chart = useMovingAxes<'line', { x: number; y: number }[]>(playing, [xEnd, yEnd])
  const last = points.at(-1)
  const total = last?.[metric === 'incidents' ? 'count' : 'customersTotal'] ?? 0
  // Carries the line on to both ends of the axis.
  const shown = last
    ? [
        ...(points[0].value > 1 ? [{ value: 1, count: 0, customersTotal: 0 }] : []),
        ...points,
        ...(last.value < lastSize ? [{ ...last, value: lastSize }] : []),
      ]
    : []

  return (
    <Line
      ref={chart}
      data={{
        datasets: [
          {
            label: metric === 'incidents' ? 'Incidents' : 'Customers affected',
            data: shown.map((p) => ({ x: p.value, y: metric === 'incidents' ? p.count : p.customersTotal })),
            borderColor: COLOR,
            backgroundColor: COLOR,
            // Each point's y holds until the next distinct value, then
            // jumps - 'before' draws the horizontal run first, then the
            // vertical step up at the next point.
            stepped: 'before',
            pointRadius: 0,
            pointHoverRadius: 4,
          },
        ],
      }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        // The line has a point only at each distinct value, so hovering
        // anywhere should snap to the nearest one along x rather than
        // requiring the cursor to sit on the line.
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const value = items[0].parsed.x ?? 0
                return `≤ ${value} ${customersNoun(value)} affected per incident`
              },
              label: (item) => {
                const value = item.parsed.y ?? 0
                const percent = total > 0 ? ` (${((value / total) * 100).toFixed(1)}%)` : ''
                return `${metricLabel(metric, value)}${percent}`
              },
            },
          },
        },
        scales: {
          x: {
            type: logX ? 'logarithmic' : 'linear',
            title: X_AXIS_TITLE,
            min: 1,
            ...movingAxis(xEnd),
            // There's no such thing as part of a customer.
            afterBuildTicks: (axis) => {
              const whole = axis.ticks.filter(({ value }) => Number.isInteger(value) && value <= axis.max)
              axis.ticks = logX ? whole : evenTicks(whole, axis.max)
            },
            ticks: logX ? { ...FLAT_TICKS, callback: (value) => logTickLabel(Number(value)) } : FLAT_TICKS,
          },
          y: yAxis(metric, yEnd),
        },
      }}
    />
  )
}

interface IncidentSizeDistributionProps {
  dbState: HistoryDbState
  moments: Moment[]
  selectedIndex: number
  // For each moment. Null until the db has loaded.
  listed: ListedSizes[] | null
  // Null when not playing.
  played: Played | null
  // Whether a tab outside already shows the title.
  titleInTab: boolean
}

export function IncidentSizeDistribution({
  dbState,
  moments,
  selectedIndex,
  listed,
  played,
  titleInTab,
}: IncidentSizeDistributionProps) {
  const moment = moments[selectedIndex] as Moment | undefined
  const [options, setOptions] = useState<DistributionOptions>({
    metric: 'incidents',
    aggregation: 'bucketed',
    xScale: 'linear',
  })

  const values = useMemo(
    () => (dbState.status === 'ready' && moment ? queryCustomersAffectedAt(dbState.db, moment.commitId) : []),
    [dbState, moment],
  )
  const points = useMemo(() => cumulativePoints(values), [values])
  // For the whole range at once, until it or the settings change.
  const moving = useMemo(() => (played && listed ? sizeAxes(listed, moments, played, options) : null), [played, listed, moments, options])

  if (dbState.status === 'loading') {
    return <p className={styles.status}>Loading incident size data…</p>
  }

  if (dbState.status === 'error') {
    return <p className={styles.status}>Couldn't load incident size data: {dbState.message}</p>
  }

  if (!moment) {
    return <p className={styles.status}>No incident size data yet.</p>
  }

  const isLog = options.xScale === 'log'
  const isBucketed = options.aggregation === 'bucketed'
  const largest = Math.max(0, ...values)
  const lastSize = moving?.lastSize ?? axisEnd(largest, MIN_SIZE_MAX)
  const bucketWidth = moving ? moving.bucketWidth(moment.chartMs) : linearBucketWidth(lastSize)
  const buckets = isLog ? logBuckets(values, lastSize) : linearBuckets(values, lastSize, bucketWidth)

  let xEnd: AxisEnd
  let yEnd: AxisEnd
  if (moving && played) {
    const now = () => played.position.current ?? moment.chartMs
    const perBucket = isBucketed && !isLog ? bucketWidth : 1
    xEnd = () => moving.x(now()) / perBucket
    yEnd = () => moving.y(now())
  } else {
    const total = options.metric === 'incidents' ? values.length : values.reduce((sum, value) => sum + value, 0)
    const highest = isBucketed ? tallestBucket(buckets, values, options.metric) : total
    xEnd = () => (isBucketed ? bucketsFor(buckets, lastSize) : lastSize)
    yEnd = () => axisEnd(highest, MIN_Y_MAX)
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.heading} data-title-in-tab={titleInTab}>
        <h2>Incident Size Distribution</h2>
        <div className={styles.controls}>
          <DistributionSettings options={options} onChange={setOptions} />
          <div className={styles.info}>
            <InfoTooltip text="How many incidents of each size there were at the selected time. Updates come from the history database, which is rebuilt about daily, so the latest one can lag the heartbeat chart." />
          </div>
        </div>
      </div>

      <div className={styles.chartWrap}>
        {isBucketed ? (
          <BarDistribution buckets={buckets} metric={options.metric} playing={moving !== null} xEnd={xEnd} yEnd={yEnd} />
        ) : (
          <CumulativeDistribution
            points={points}
            metric={options.metric}
            logX={isLog}
            lastSize={lastSize}
            playing={moving !== null}
            xEnd={xEnd}
            yEnd={yEnd}
          />
        )}
      </div>
    </div>
  )
}
