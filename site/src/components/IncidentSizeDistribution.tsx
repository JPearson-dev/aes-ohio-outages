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
  CategoryScale,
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
  logBuckets,
  queryCustomersAffectedAt,
  tallestBucket,
  type CumulativePoint,
  type SizeDistributionBucket,
} from '../lib/sizeDistribution'
import { axisEnd, highestIn, momentsAround, type ListedSizes } from '../lib/steadyAxis'
import { InfoTooltip } from './InfoTooltip'
import { DistributionSettings, type DistributionMetric, type DistributionOptions } from './DistributionSettings'
import styles from './IncidentSizeDistribution.module.css'

ChartJS.register(BarElement, CategoryScale, LinearScale, LineElement, LogarithmicScale, PointElement, Tooltip)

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

const yAxis = (metric: DistributionMetric, max: number) =>
  ({
    type: 'linear',
    beginAtZero: true,
    max,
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

// For the bar chart, a log x axis means log-width buckets (see logBuckets) shown as
// equal-width bars on a category axis, not a numeric log scale - bars on a
// numeric log axis would just be very thin at the large end.
function BarDistribution({ buckets, metric, yMax }: { buckets: SizeDistributionBucket[]; metric: DistributionMetric; yMax: number }) {
  return (
    <Bar
      data={{
        labels: buckets.map(bucketLabel),
        datasets: [
          {
            label: metric === 'incidents' ? 'Incidents' : 'Customers affected',
            data: buckets.map((b) => (metric === 'incidents' ? b.count : b.customersTotal)),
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
          x: { title: X_AXIS_TITLE, ticks: FLAT_TICKS },
          y: yAxis(metric, yMax),
        },
      }}
    />
  )
}

function CumulativeDistribution({
  points,
  metric,
  logX,
  xMax,
  yMax,
}: {
  points: CumulativePoint[]
  metric: DistributionMetric
  logX: boolean
  xMax: number
  yMax: number
}) {
  const last = points.at(-1)
  const total = last?.[metric === 'incidents' ? 'count' : 'customersTotal'] ?? 0
  // Carries the line on to both ends of the axis.
  const shown = last
    ? [
        ...(points[0].value > 1 ? [{ value: 1, count: 0, customersTotal: 0 }] : []),
        ...points,
        ...(last.value < xMax ? [{ ...last, value: xMax }] : []),
      ]
    : []

  return (
    <Line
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
            // There's no such thing as part of a customer.
            afterBuildTicks: (axis) => {
              axis.ticks = axis.ticks.filter(({ value }) => Number.isInteger(value))
            },
            ticks: logX ? { ...FLAT_TICKS, callback: (value) => logTickLabel(Number(value)) } : FLAT_TICKS,
            min: 1,
            max: xMax,
          },
          y: yAxis(metric, yMax),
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
  // How far around the selected moment the axes should cover, or 0.
  holdMs: number
  // Whether a tab outside already shows the title.
  titleInTab: boolean
}

export function IncidentSizeDistribution({
  dbState,
  moments,
  selectedIndex,
  listed,
  holdMs,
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
  const around = moment ? momentsAround(moments, selectedIndex, holdMs) : { from: 0, to: -1 }
  const xMax = axisEnd(listed ? highestIn(around, (index) => listed[index].largest) : 0, MIN_SIZE_MAX)
  const buckets = options.xScale === 'log' ? logBuckets(values, xMax) : linearBuckets(values, xMax)
  const points = useMemo(() => cumulativePoints(values), [values])

  if (dbState.status === 'loading') {
    return <p className={styles.status}>Loading incident size data…</p>
  }

  if (dbState.status === 'error') {
    return <p className={styles.status}>Couldn't load incident size data: {dbState.message}</p>
  }

  if (!moment) {
    return <p className={styles.status}>No incident size data yet.</p>
  }

  const heightAt = ({ sizes, customers }: ListedSizes) => {
    if (options.aggregation === 'bucketed') return tallestBucket(buckets, sizes, options.metric)
    return options.metric === 'incidents' ? sizes.length : customers
  }
  const yMax = axisEnd(listed ? highestIn(around, (index) => heightAt(listed[index])) : 0, MIN_Y_MAX)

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
        {options.aggregation === 'bucketed' ? (
          <BarDistribution buckets={buckets} metric={options.metric} yMax={yMax} />
        ) : (
          <CumulativeDistribution points={points} metric={options.metric} logX={options.xScale === 'log'} xMax={xMax} yMax={yMax} />
        )}
      </div>
    </div>
  )
}
