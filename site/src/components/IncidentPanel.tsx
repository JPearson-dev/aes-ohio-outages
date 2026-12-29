/**
 * Side panel with one incident's history: headline numbers, customers over
 * time with a scrub bar, and a table of what changed.
 *
 * The scrub bar moves the page's shared selected moment, so the map and the
 * other charts follow along. There's no map here: reported locations are
 * approximate and shift from poll to poll, so there's no path to show.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent, type Ref } from 'react'
import { gapBetween, missedUpdates, useDataGaps, type DataGap } from '../lib/dataGaps'
import {
  formatChartMs,
  formatDuration,
  incidentSpan,
  meaningfulReports,
  naiveMs,
  reportAt,
  type IncidentHistory,
  type IncidentSpan,
} from '../lib/incidentHistory'
import { nearestMomentIndex, type Moment } from '../lib/moments'
import { InfoTooltip } from './InfoTooltip'
import styles from './IncidentPanel.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

interface IncidentPanelProps {
  ref: Ref<HTMLElement>
  incidentId: number
  history: IncidentHistory | null
  moments: Moment[]
  // Index into moments of the page's selected moment.
  selectedIndex: number
  onSelectIndex: (index: number) => void
  onClose: () => void
}

export function IncidentPanel({ ref, incidentId, history, onClose, ...rest }: IncidentPanelProps) {
  const span = useMemo(() => history && incidentSpan(history, rest.moments), [history, rest.moments])
  const closeButton = useRef<HTMLButtonElement>(null)

  // Move keyboard users into the panel, and back where they were on close.
  useEffect(() => {
    const previous = document.activeElement
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <aside ref={ref} className={styles.panel} aria-label={`Incident ${incidentId}`}>
      <div className={styles.heading}>
        <h2>Incident {incidentId}</h2>
        <button ref={closeButton} type="button" className={styles.close} aria-label="Close incident" onClick={onClose}>
          ✕
        </button>
      </div>
      {history && span ? (
        <IncidentDetails history={history} span={span} {...rest} />
      ) : (
        <p>No history found for this incident.</p>
      )}
    </aside>
  )
}

function countyName(county: string): string {
  return county.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function Stat({ label, value, note, info }: { label: string; value: string; note?: string; info?: string }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd>
        {value}
        {note && <span className={styles.note}>{note}</span>}
        {info && <InfoTooltip text={info} />}
      </dd>
    </div>
  )
}

interface IncidentDetailsProps {
  history: IncidentHistory
  span: IncidentSpan
  moments: Moment[]
  selectedIndex: number
  onSelectIndex: (index: number) => void
}

function IncidentDetails({ history, span, moments, selectedIndex, onSelectIndex }: IncidentDetailsProps) {
  const { firstIndex, lastIndex, goneIndex } = span
  const ongoing = goneIndex === null
  const last = history.reports[history.reports.length - 1]
  const peak = Math.max(...history.reports.map((report) => report.customersAffected))
  const changes = meaningfulReports(history.reports)
  const firstSeenMs = moments[firstIndex].chartMs
  const lastSeenMs = moments[lastIndex].chartMs
  const startMs = last.outageTime ? naiveMs(last.outageTime) : null
  const estimate = last.estimateTime ? formatChartMs(naiveMs(last.estimateTime)) : 'None given'
  const lasted = startMs === null ? 'Unknown' : formatDuration(lastSeenMs - startMs)
  const gaps = useDataGaps()
  // Whether it left the list during a stretch we have no data for.
  const endGap = goneIndex === null ? null : gapBetween(gaps, lastSeenMs, moments[goneIndex].chartMs)
  const indexOf = (commitId: number) => moments.findIndex((moment) => moment.commitId === commitId)

  const selected = moments[selectedIndex]
  const report = reportAt(history, selected.commitId)

  return (
    <>
      <p className={styles.status}>
        {history.county ? `${countyName(history.county)} County` : 'County not given'} ·{' '}
        {ongoing ? `ongoing as of ${formatChartMs(lastSeenMs)}` : 'no longer listed'}
      </p>

      <dl className={styles.stats}>
        {ongoing && <Stat label="Customers now" value={numberFormat.format(last.customersAffected)} />}
        <Stat label="Peak customers" value={numberFormat.format(peak)} />
        {!ongoing && (
          <Stat
            label="Lasted at least"
            value={lasted}
            info={
              startMs === null
                ? 'AES Ohio gave no start time for this incident.'
                : `From the start AES Ohio reported (${formatChartMs(startMs)}) to when we last saw it listed (${formatChartMs(lastSeenMs)}). It was gone in the next data we have (${formatChartMs(moments[goneIndex].chartMs)}), so it ended somewhere between those two.${
                    endGap ? ` We're missing ${missedUpdates(endGap)} update${missedUpdates(endGap) === 1 ? '' : 's'} in between.` : ''
                  }`
            }
          />
        )}
        <Stat
          label="Reported start"
          value={startMs === null ? 'Not given' : formatChartMs(startMs)}
          note={`First seen ${formatChartMs(firstSeenMs)}`}
        />
        {ongoing ? (
          <Stat label="Expected back" value={estimate} note={`Out for ${lasted} so far`} />
        ) : (
          <>
            <Stat
              label="Last seen"
              value={formatChartMs(lastSeenMs)}
              note={`Gone by ${formatChartMs(moments[goneIndex].chartMs)}`}
            />
            <Stat label="Last estimate" value={estimate} />
          </>
        )}
      </dl>

      <h3>Customers affected</h3>
      <CustomersTimeline
        history={history}
        firstIndex={firstIndex}
        endIndex={goneIndex ?? lastIndex}
        moments={moments}
        gaps={gaps}
        selectedIndex={selectedIndex}
        onSelectIndex={onSelectIndex}
      />
      <p className={styles.selected} aria-live="polite">
        <strong>{formatChartMs(selected.chartMs)}:</strong>{' '}
        {report
          ? `${numberFormat.format(report.customersAffected)} affected, ${
              report.estimateTime ? `expected back ${formatChartMs(naiveMs(report.estimateTime))}` : 'no estimate'
            }`
          : selectedIndex < firstIndex
            ? `not listed yet, first seen ${formatDuration(firstSeenMs - selected.chartMs)} later`
            : `no longer listed, last seen ${formatDuration(selected.chartMs - lastSeenMs)} earlier`}
      </p>

      <h3>Changes</h3>
      <table className={styles.changes}>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Customers</th>
            <th scope="col">Expected back</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change, i) => {
            const index = indexOf(change.commitId)
            const startRevised = i > 0 && change.outageTime !== changes[i - 1].outageTime
            return (
              <tr key={change.commitId}>
                <td>
                  <button type="button" onClick={() => onSelectIndex(index)}>
                    {formatChartMs(moments[index].chartMs)}
                  </button>
                </td>
                <td>{numberFormat.format(change.customersAffected)}</td>
                <td>
                  {change.estimateTime ? formatChartMs(naiveMs(change.estimateTime)) : '–'}
                  {startRevised && change.outageTime && (
                    <span className={styles.note}>Start changed to {formatChartMs(naiveMs(change.outageTime))}</span>
                  )}
                </td>
              </tr>
            )
          })}
          {goneIndex !== null && (
            <tr>
              <td>
                <button type="button" onClick={() => onSelectIndex(goneIndex)}>
                  {formatChartMs(moments[goneIndex].chartMs)}
                </button>
              </td>
              <td colSpan={2}>No longer listed</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className={styles.footnote}>
        Times are Eastern, from AES Ohio's updates every 15 minutes. Gray stripes on the chart are updates we're missing. An incident leaving AES Ohio's list
        usually means power is back, but it could also have been merged into another one.
      </p>
    </>
  )
}

const CHART_WIDTH = 300
const CHART_HEIGHT = 72

interface CustomersTimelineProps {
  history: IncidentHistory
  firstIndex: number
  // The first moment it was gone, or the latest moment if it's ongoing.
  endIndex: number
  moments: Moment[]
  gaps: DataGap[]
  selectedIndex: number
  onSelectIndex: (index: number) => void
}

// Customers affected as a step line, with a slider on the same time scale.
function CustomersTimeline({
  history,
  firstIndex,
  endIndex,
  moments,
  gaps,
  selectedIndex,
  onSelectIndex,
}: CustomersTimelineProps) {
  const start = moments[firstIndex].chartMs
  const end = moments[endIndex].chartMs
  if (end <= start) return <p className={styles.status}>Only seen once, so there's no timeline yet.</p>

  const msOf = new Map(moments.slice(firstIndex, endIndex + 1).map((moment) => [moment.commitId, moment.chartMs]))
  const peak = Math.max(...history.reports.map((report) => report.customersAffected), 1)
  const x = (ms: number) => ((ms - start) / (end - start)) * CHART_WIDTH
  const y = (customers: number) => CHART_HEIGHT - 1 - (customers / peak) * (CHART_HEIGHT - 4)
  // Step to each new value at the moment it was reported, hold, then drop to
  // zero if it's gone by the end.
  const steps = history.reports
    .map((report, i) => {
      const at = x(msOf.get(report.commitId) ?? start).toFixed(1)
      return i === 0 ? `M${at},${y(report.customersAffected)}` : `H${at}V${y(report.customersAffected)}`
    })
    .join('')
  const gone = moments[endIndex].commitId > history.lastCommit
  const line = `${steps}H${CHART_WIDTH}${gone ? `V${y(0)}` : ''}`
  const selectedMs = Math.min(Math.max(moments[selectedIndex].chartMs, start), end)
  // The page's selected moment can be outside this incident's life, where the
  // slider can only stop at its nearer end.
  const outside = selectedIndex < firstIndex ? 'before' : selectedIndex > endIndex ? 'after' : null

  const select = (index: number) => onSelectIndex(Math.min(Math.max(index, firstIndex), endIndex))
  // Step by moment rather than by a fixed time: checks are unevenly spaced,
  // and a fixed step could be too small to ever reach the next one.
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    select(selectedIndex + step)
  }

  return (
    <div className={styles.timeline} data-outside={outside ?? undefined}>
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <path className={styles.area} d={`${line}V${CHART_HEIGHT}H0Z`} />
        {gaps
          .filter((gap) => gap.end > start && gap.start < end)
          .map((gap) => {
            const left = x(Math.max(gap.start, start))
            return (
              <rect
                key={gap.start}
                className={styles.gap}
                x={left}
                width={x(Math.min(gap.end, end)) - left}
                height={CHART_HEIGHT}
              />
            )
          })}
        <path className={styles.line} d={line} />
        {!outside && <path className={styles.cursor} d={`M${x(selectedMs)},0V${CHART_HEIGHT}`} />}
      </svg>
      {outside && (
        <span className={styles.outside}>
          {outside === 'before' ? '◀ Selected time is earlier' : 'Selected time is later ▶'}
        </span>
      )}
      <input
        type="range"
        aria-label="Moment in this incident's history"
        aria-valuetext={formatChartMs(moments[selectedIndex].chartMs)}
        min={start}
        max={end}
        step={60_000}
        value={selectedMs}
        onChange={(event) => select(nearestMomentIndex(moments, Number(event.target.value)))}
        onKeyDown={onKeyDown}
      />
      <div className={styles.ends}>
        <span>{formatChartMs(start)}</span>
        <span>{formatChartMs(end)}</span>
      </div>
    </div>
  )
}
