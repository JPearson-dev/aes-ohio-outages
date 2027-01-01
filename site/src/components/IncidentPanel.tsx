/**
 * Side panel contents: one incident's history, with headline numbers,
 * customers over time with a scrub bar, and a table of what changed.
 *
 * The scrub bar moves the page's shared selected moment, so the map and the
 * other charts follow along. There's no map here: incidents almost never really
 * move, so there's no path to show. The table says when one did.
 */
import { Fragment, useMemo, type KeyboardEvent } from 'react'
import { PLAUSIBLE_INCIDENT_BOUNDS } from '../config'
import { gapBetween, missedUpdates, useDataGaps, type DataGap } from '../lib/dataGaps'
import {
  countyLabel,
  formatChartMs,
  formatDuration,
  incidentChanges,
  incidentSpan,
  incidentTotals,
  naiveMs,
  nearestReport,
  reportAt,
  type IncidentHistory,
  type IncidentSpan,
} from '../lib/incidentHistory'
import { hasUsableLocation } from '../lib/incidents'
import type { MergedIncident, ProbableMerges } from '../lib/merges'
import { nearestMomentIndex, type Moment } from '../lib/moments'
import { InfoTooltip } from './InfoTooltip'
import styles from './IncidentPanel.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

interface IncidentPanelProps {
  history: IncidentHistory | null
  merges: ProbableMerges
  onOpenIncident: (id: number) => void
  moments: Moment[]
  // Index into moments of the page's selected moment.
  selectedIndex: number
  onSelectIndex: (index: number) => void
}

export function IncidentPanel({ history, ...rest }: IncidentPanelProps) {
  const span = useMemo(() => history && incidentSpan(history, rest.moments), [history, rest.moments])
  if (!history || !span) return <p>No history found for this incident.</p>
  return <IncidentDetails history={history} span={span} {...rest} />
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

interface MergeNoteProps {
  lead: string
  incidents: MergedIncident[]
  onOpen: (id: number) => void
}

// e.g. "Probably became incident 1823093 (323 customers)."
function MergeNote({ lead, incidents, onOpen }: MergeNoteProps) {
  if (incidents.length === 0) return null
  return (
    <p className={styles.aside}>
      {lead}{' '}
      {incidents.map(({ id, customersAffected }, i) => (
        <Fragment key={id}>
          {i > 0 && ', '}
          <button type="button" onClick={() => onOpen(id)}>
            {id}
          </button>{' '}
          ({numberFormat.format(customersAffected)}
          {/* Once is enough: there can be over a dozen. */}
          {i === 0 && (customersAffected === 1 ? ' customer' : ' customers')})
        </Fragment>
      ))}
      .
    </p>
  )
}

interface IncidentDetailsProps extends Omit<IncidentPanelProps, 'history'> {
  history: IncidentHistory
  span: IncidentSpan
}

function IncidentDetails({
  history,
  span,
  merges,
  onOpenIncident,
  moments,
  selectedIndex,
  onSelectIndex,
}: IncidentDetailsProps) {
  const { firstIndex, lastIndex, goneIndex } = span
  const includes = merges.from.filter((other) => other.onlyMatch)
  const mightInclude = merges.from.filter((other) => !other.onlyMatch)
  const ongoing = goneIndex === null
  const last = history.reports[history.reports.length - 1]
  const { peak, startMs, durationMs } = incidentTotals(history, span, moments)
  const changes = incidentChanges(history)
  const firstSeenMs = moments[firstIndex].chartMs
  const lastSeenMs = moments[lastIndex].chartMs
  const estimate = last.estimateTime ? formatChartMs(naiveMs(last.estimateTime)) : 'None given'
  const lasted = durationMs === null ? 'Unknown' : formatDuration(durationMs)
  const gaps = useDataGaps()
  // Whether it left the list during a stretch we have no data for.
  const endGap = goneIndex === null ? null : gapBetween(gaps, lastSeenMs, moments[goneIndex].chartMs)
  const indexOf = (commitId: number) => moments.findIndex((moment) => moment.commitId === commitId)

  const selected = moments[selectedIndex]
  const report = reportAt(history, selected.commitId)
  const onMap = hasUsableLocation(nearestReport(history, selected.commitId), PLAUSIBLE_INCIDENT_BOUNDS)
  const everOnMap = history.reports.some((each) => hasUsableLocation(each, PLAUSIBLE_INCIDENT_BOUNDS))

  return (
    <>
      <p className={styles.status}>
        {countyLabel(history) ?? 'County not given'} ·{' '}
        {ongoing ? `ongoing as of ${formatChartMs(lastSeenMs)}` : 'no longer listed'}
      </p>
      {!onMap && (
        <p className={styles.noLocation}>
          {everOnMap
            ? "AES Ohio's location for this incident wasn't usable at this time, so it's missing from the map."
            : "AES Ohio didn't give a usable location for this incident, so it isn't on the map."}
        </p>
      )}
      {history.likelyTransmission && (
        <p className={styles.aside}>Believed to be a problem with a transmission line, which can affect a wide area.</p>
      )}
      <MergeNote
        lead={merges.into.length === 1 ? 'Probably became incident' : 'Probably became one of'}
        incidents={merges.into}
        onOpen={onOpenIncident}
      />
      <MergeNote
        lead={`Probably includes earlier ${includes.length === 1 ? 'incident' : 'incidents'}`}
        incidents={includes}
        onOpen={onOpenIncident}
      />
      <MergeNote
        lead={`Might include earlier ${mightInclude.length === 1 ? 'incident' : 'incidents'}`}
        incidents={mightInclude}
        onOpen={onOpenIncident}
      />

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
            : selectedIndex < lastIndex
              ? 'not listed at this time, but it came back later'
              : `no longer listed, last seen ${formatDuration(selected.chartMs - lastSeenMs)} earlier`}
      </p>

      <h3>Changes</h3>
      <table className={`${styles.changes} ${styles.history}`}>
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
            const { report: changed, returned } = change
            const previous = changes.slice(0, i).findLast((earlier) => earlier.report)?.report
            const notes = [
              returned && 'Listed again',
              changed?.relocated && 'Location changed',
              changed?.outageTime &&
                previous &&
                changed.outageTime !== previous.outageTime &&
                `Start changed to ${formatChartMs(naiveMs(changed.outageTime))}`,
            ].filter(Boolean)
            // Faded where nothing changed, so that what did stands out.
            const fade = (same: boolean | null | undefined) => (same ? styles.unchanged : undefined)
            return (
              <Fragment key={change.commitId}>
                <tr className={notes.length > 0 ? styles.noted : undefined}>
                  <td rowSpan={notes.length > 0 ? 2 : undefined}>
                    <button type="button" onClick={() => onSelectIndex(index)}>
                      {formatChartMs(moments[index].chartMs)}
                    </button>
                  </td>
                  {changed ? (
                    <>
                      <td className={fade(previous && changed.customersAffected === previous.customersAffected)}>
                        {numberFormat.format(changed.customersAffected)}
                      </td>
                      <td className={fade(previous && changed.estimateTime === previous.estimateTime)}>
                        {changed.estimateTime ? formatChartMs(naiveMs(changed.estimateTime)) : '–'}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2}>Not listed for a while</td>
                  )}
                </tr>
                {/* About the incident as a whole, so under both columns. */}
                {notes.length > 0 && (
                  <tr>
                    <td colSpan={2} className={styles.changeNote}>
                      {notes.join(' · ')}
                    </td>
                  </tr>
                )}
              </Fragment>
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
        usually means power is back, but it could also have been merged into another one. AES Ohio doesn't say which
        incidents merged, so that's our guess from their times and places.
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

  // Moments can share a commit. Things changed at the first of them, which goes
  // last here to win.
  const msOf = new Map(
    moments
      .slice(firstIndex, endIndex + 1)
      .reverse()
      .map((moment) => [moment.commitId, moment.chartMs]),
  )
  const peak = Math.max(...history.reports.map((report) => report.customersAffected), 1)
  const x = (ms: number) => ((ms - start) / (end - start)) * CHART_WIDTH
  const y = (customers: number) => CHART_HEIGHT - 1 - (customers / peak) * (CHART_HEIGHT - 4)
  // Step to each new value at the moment it was reported, hold, then drop to
  // zero while it's off the list and if it's gone by the end.
  const steps = incidentChanges(history)
    .map(({ commitId, report }, i) => {
      const at = x(msOf.get(commitId) ?? start).toFixed(1)
      const customers = y(report?.customersAffected ?? 0)
      return i === 0 ? `M${at},${customers}` : `H${at}V${customers}`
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
