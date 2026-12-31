import { useEffect, useMemo, useState } from 'react'
import {
  Chart as ChartJS,
  TimeScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  type ChartType,
  type Plugin,
} from 'chart.js'
import 'chartjs-adapter-date-fns'
import { Line } from 'react-chartjs-2'
import { fetchHeartbeat, type HeartbeatRow } from '../api/heartbeat'
import { SHOW_OUTAGE_BANDS } from '../config'
import { findDataGaps, heartbeatMs, type DataGap } from '../lib/dataGaps'
import { momentMarker } from '../lib/momentMarker'
import { findOutages, type Outage } from '../lib/outages'
import { toggleLegendItem } from '../lib/legend'
import { ChartLegend, type ChartLegendItem } from './ChartLegend'
import { InfoTooltip } from './InfoTooltip'
import { OutageKey } from './OutageKey'
import styles from './HeartbeatChart.module.css'

ChartJS.register(TimeScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const SERIES: (ChartLegendItem & { yAxisID: string })[] = [
  { key: 'customers', label: 'Customers affected', color: '#E69F00', dash: 'solid', yAxisID: 'y' },
  { key: 'incidents', label: 'Incident count', color: '#0072B2', dash: 'dashed', yAxisID: 'y1' },
  { key: 'avg', label: 'Avg customers/incident', color: '#009E73', dash: 'dotted', yAxisID: 'y2' },
]

interface HeartbeatChartProps {
  // x value (see Moment.chartMs) to draw the selected-moment marker at.
  selectedMs?: number
  // Called with the clicked x value; omitted while there's nothing to select.
  onSelect?: (chartMs: number) => void
}

interface OutagesOptions {
  outages?: Outage[]
}

interface DataGapsOptions {
  gaps?: DataGap[]
}

declare module 'chart.js' {
  interface PluginOptionsByType<TType extends ChartType> {
    dataGaps?: DataGapsOptions
    outages?: OutagesOptions
  }
}

// Shades stretches with no data, faintly: at this chart's scale, only gaps of
// several hours are wide enough to notice.
const dataGapBands: Plugin<'line', DataGapsOptions> = {
  id: 'dataGaps',
  beforeDatasetsDraw(chart, _args, options) {
    const { ctx, chartArea, scales } = chart
    ctx.save()
    ctx.fillStyle = 'rgb(128 128 128 / 25%)'
    for (const { start, end } of options.gaps ?? []) {
      const left = Math.max(scales.x.getPixelForValue(start), chartArea.left)
      const right = Math.min(scales.x.getPixelForValue(end), chartArea.right)
      if (right > left) ctx.fillRect(left, chartArea.top, right - left, chartArea.height)
    }
    ctx.restore()
  },
}

const MIN_BAND_PX = 3

// Colors the background during outages. Short ones would be under a pixel wide
// here, so they get a minimum width.
const outageBands: Plugin<'line', OutagesOptions> = {
  id: 'outages',
  beforeDatasetsDraw(chart, _args, options) {
    const { ctx, chartArea, scales } = chart
    const colors = getComputedStyle(chart.canvas)
    ctx.save()
    for (const { start, end, kind } of options.outages ?? []) {
      const [from, to] = [scales.x.getPixelForValue(start), scales.x.getPixelForValue(end)]
      const width = Math.max(to - from, MIN_BAND_PX)
      ctx.fillStyle = colors.getPropertyValue(`--band-${kind}`)
      ctx.fillRect(Math.max((from + to - width) / 2, chartArea.left), chartArea.top, width, chartArea.height)
    }
    ctx.restore()
  },
}

const PLUGINS = [momentMarker, dataGapBands, outageBands]

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: HeartbeatRow[] }

export function HeartbeatChart({ selectedMs, onSelect }: HeartbeatChartProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set(['avg']))

  useEffect(() => {
    let cancelled = false

    fetchHeartbeat()
      .then((rows) => {
        if (!cancelled) setState({ status: 'ready', rows })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'Unknown error',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Kept between renders, with timestamps already parsed: otherwise Chart.js
  // parses every one again each time the selected-moment marker moves.
  const data = useMemo(() => {
    const rows = (state.status === 'ready' ? state.rows : []).map((row) => ({
      ...row,
      ms: heartbeatMs(row),
    }))
    return {
      datasets: [
        {
          label: 'Customers affected',
          data: rows.map((row) => ({ x: row.ms, y: row.totalCustomersAffected })),
          borderColor: '#E69F00',
          backgroundColor: '#E69F00',
          yAxisID: 'y',
          pointRadius: 0,
          tension: 0.15,
          hidden: hidden.has('customers'),
        },
        {
          label: 'Incident count',
          data: rows.map((row) => ({ x: row.ms, y: row.incidentCount })),
          borderColor: '#0072B2',
          backgroundColor: '#0072B2',
          borderDash: [6, 3],
          yAxisID: 'y1',
          pointRadius: 0,
          tension: 0.15,
          hidden: hidden.has('incidents'),
        },
        {
          label: 'Avg customers/incident',
          data: rows.map((row) => ({
            x: row.ms,
            y: row.incidentCount === 0 ? null : row.totalCustomersAffected / row.incidentCount,
          })),
          borderColor: '#009E73',
          backgroundColor: '#009E73',
          borderDash: [2, 2],
          yAxisID: 'y2',
          pointRadius: 0,
          tension: 0.15,
          hidden: hidden.has('avg'),
        },
      ],
    }
  }, [state, hidden])

  const gaps = useMemo(() => (state.status === 'ready' ? findDataGaps(state.rows.map(heartbeatMs)) : []), [state])

  const outages = useMemo(
    () =>
      SHOW_OUTAGE_BANDS && state.status === 'ready'
        ? findOutages(state.rows.map((row) => ({ ms: heartbeatMs(row), value: row.totalCustomersAffected })))
        : [],
    [state],
  )

  if (state.status === 'loading') {
    return <p className={styles.status}>Loading heartbeat data…</p>
  }

  if (state.status === 'error') {
    return <p className={styles.status}>Couldn't load heartbeat data: {state.message}</p>
  }

  function toggleSeries(key: string) {
    setHidden((prev) => toggleLegendItem(prev, key, SERIES.length))
  }

  return (
    <div className={styles.chartWrap}>
      <InfoTooltip text="Shows roughly up-to-date data (expected staleness less than 20 min). Faint gray bands are times we have no data for. Customers affected is AES Ohio's own total, which leaves out incidents it gives no county for." />

      <ChartLegend label="Lines" items={SERIES} hidden={hidden} onToggle={toggleSeries} />
      {SHOW_OUTAGE_BANDS && <OutageKey />}

      <div className={styles.canvas}>
        <Line
          plugins={PLUGINS}
          data={data}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            onClick: (event, _elements, chart) => {
              if (!onSelect || event.x === null) return
              const chartMs = chart.scales.x.getValueForPixel(event.x)
              if (chartMs !== undefined) onSelect(chartMs)
            },
            onHover: (_event, _elements, chart) => {
              chart.canvas.style.cursor = onSelect ? 'pointer' : ''
            },
            plugins: { legend: { display: false }, momentMarker: { at: selectedMs }, dataGaps: { gaps }, outages: { outages } },
            scales: {
              x: {
                type: 'time',
                time: { unit: 'day' },
              },
              y: {
                type: 'linear',
                position: 'left',
                beginAtZero: true,
                display: !hidden.has('customers'),
                title: { display: true, text: 'Customers affected', color: '#ce9c2d' },
                ticks: { color: '#ce9c2d' },
              },
              y1: {
                type: 'linear',
                position: 'right',
                beginAtZero: true,
                display: !hidden.has('incidents'),
                title: { display: true, text: 'Incident count', color: '#2d7daa' },
                ticks: { color: '#2d7daa' },
                grid: { drawOnChartArea: false },
              },
              y2: {
                type: 'linear',
                position: 'right',
                beginAtZero: true,
                display: !hidden.has('avg'),
                title: { display: true, text: 'Avg customers/incident', color: '#00785a' },
                ticks: { color: '#00785a' },
                grid: { drawOnChartArea: false },
              },
            },
          }}
        />
      </div>
    </div>
  )
}
