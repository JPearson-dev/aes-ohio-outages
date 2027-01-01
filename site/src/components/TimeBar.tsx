/**
 * The page's time controls: customers affected over a range of time, with a
 * cursor to drag to the moment to show, and buttons to change either.
 *
 * One bar that zooms, rather than a second one for picking the range: that one
 * would need to cover every year we have.
 */
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { SHOW_OUTAGE_BANDS } from '../config'
import { findDataGaps } from '../lib/dataGaps'
import { formatChartMs } from '../lib/incidentHistory'
import { formatMinute, formatMoment, nearestMomentIndex, type Moment, type MomentSelection } from '../lib/moments'
import { findOutages } from '../lib/outages'
import { SPANS, clampRange, linePaths, peaksInRange, rangeAround, spanOf, timeTicks, type TimePoint, type TimeRange } from '../lib/timeRange'
import { useHeartbeat } from '../lib/useHeartbeat'
import { useCompactLayout } from '../lib/useMediaQuery'
import { CopyLinkButton } from './CopyLinkButton'
import styles from './TimeBar.module.css'

const NO_POINTS: TimePoint[] = []
const WIDTH = 1000
// So a short outage can still be seen on a long range.
const MIN_BAND_WIDTH = 3
const HEIGHT = 48
// About one per pixel on a phone, two pixels on a desktop.
const STEPS = 500
// Links hold times to the minute, so lengths don't quite match.
const SPAN_TOLERANCE_MS = 5 * 60_000

// Every month, morning and afternoon, with as many digits as there can be: the
// time's button is as wide as the widest, so it holds still as time passes.
const TIME_SIZES = Array.from({ length: 24 }, (_, i) => {
  const date = new Date(2026, i >> 1, 28, i % 2 === 0 ? 0 : 12, 58)
  return { commitId: 0, fetchedAt: date, chartMs: date.getTime() }
})

const numberFormat = new Intl.NumberFormat('en-US')
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const hourFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric' })

// Midnights read as their date.
function tickLabel(ms: number): string {
  return new Date(ms).getHours() === 0 ? dayFormat.format(ms) : hourFormat.format(ms)
}

interface TimeBarProps extends MomentSelection {
  range: TimeRange
  // All the time there's data for.
  extent: TimeRange
  // Changes the range, and the selected moment along with it if given.
  onChangeRange: (range: TimeRange, index?: number) => void
  // Link to exactly what's on screen.
  shareHash: string
  playing: boolean
  onTogglePlay: () => void
  // See usePlayback.
  playhead: RefObject<HTMLDivElement | null>
}

export function TimeBar({
  moments,
  selectedIndex,
  onSelectIndex,
  range,
  extent,
  onChangeRange,
  shareHash,
  playing,
  onTogglePlay,
  playhead,
}: TimeBarProps) {
  const heartbeat = useHeartbeat()
  // Without them there's still a bar to drag, just nothing drawn on it.
  const points = heartbeat.status === 'ready' ? heartbeat.points : NO_POINTS
  const [jumping, setJumping] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const compact = useCompactLayout()

  const { start, end } = range
  const span = spanOf(range)
  const x = (ms: number) => ((ms - start) / span) * WIDTH

  const { line, area, peak } = useMemo(() => {
    const visible = { start, end }
    const shown = peaksInRange(points, visible, STEPS)
    const highest = Math.max(...shown.filter(({ ms }) => ms >= start && ms <= end).map(({ value }) => value), 1)
    return { ...linePaths(shown, visible, highest, WIDTH, HEIGHT), peak: highest }
  }, [points, start, end])
  const allGaps = useMemo(() => findDataGaps(points.map(({ ms }) => ms)), [points])
  const allOutages = useMemo(() => (SHOW_OUTAGE_BANDS ? findOutages(points) : []), [points])
  const outages = allOutages.filter((outage) => outage.end > start && outage.start < end)
  const gaps = allGaps.filter((gap) => gap.end > start && gap.start < end)

  const moment = moments[selectedIndex]
  // Always Eastern; the zone is left off where space is short.
  const timeText = (at: Moment) => (compact ? `${formatMoment(at).replace(/ \w+$/, '')} ▾` : formatMoment(at))
  const latestIndex = moments.length - 1

  const selectAt = (event: PointerEvent) => {
    const { left, width } = track.current!.getBoundingClientRect()
    const fraction = Math.min(Math.max((event.clientX - left) / width, 0), 1)
    onSelectIndex(nearestWithin(start + fraction * span))
  }
  // The nearest moment to an end of the bar can be just past it, which would
  // move the bar under the cursor.
  const nearestWithin = (ms: number) => {
    const index = nearestMomentIndex(moments, ms)
    if (moments[index].chartMs < start && index < latestIndex) return index + 1
    if (moments[index].chartMs > end && index > 0) return index - 1
    return index
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === ' ') {
      event.preventDefault()
      onTogglePlay()
      return
    }
    const day = 24 * 60 * 60_000
    const target = {
      ArrowLeft: selectedIndex - 1,
      ArrowDown: selectedIndex - 1,
      ArrowRight: selectedIndex + 1,
      ArrowUp: selectedIndex + 1,
      PageDown: nearestMomentIndex(moments, moment.chartMs - day),
      PageUp: nearestMomentIndex(moments, moment.chartMs + day),
      Home: nearestWithin(start),
      End: nearestWithin(end),
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    onSelectIndex(Math.min(Math.max(target, 0), latestIndex))
  }

  // Moves by the bar's own length. The cursor keeps its place on the bar.
  const shift = (direction: -1 | 1) => {
    const next = clampRange({ start: start + direction * span, end: end + direction * span }, extent)
    onChangeRange(next, nearestMomentIndex(moments, moment.chartMs + next.start - start))
  }

  const isAll = span >= spanOf(extent) - SPAN_TOLERANCE_MS
  const preset = isAll ? 'all' : SPANS.find(({ ms }) => Math.abs(ms - span) < SPAN_TOLERANCE_MS)?.ms
  const zoom = (value: string) =>
    onChangeRange(value === 'all' ? extent : rangeAround(moment.chartMs, Number(value), extent))

  const latest = (
    <button type="button" disabled={selectedIndex === latestIndex} onClick={() => onSelectIndex(latestIndex)}>
      Latest
    </button>
  )

  return (
    <div className={styles.bar} role="group" aria-label="Time">
      <div className={styles.controls}>
        <button
          type="button"
          aria-label="Previous update"
          disabled={selectedIndex === 0}
          onClick={() => onSelectIndex(selectedIndex - 1)}
        >
          ‹
        </button>
        <button
          type="button"
          className={styles.moment}
          title={compact ? 'More time options' : 'Go to a date and time'}
          aria-expanded={jumping}
          aria-label={compact ? `${formatMoment(moment)}, more time options` : undefined}
          onClick={() => setJumping(!jumping)}
        >
          <span className={styles.sizer} aria-hidden="true">
            {TIME_SIZES.map(timeText).join('\n')}
          </span>
          {timeText(moment)}
        </button>
        <button
          type="button"
          aria-label="Next update"
          disabled={selectedIndex === latestIndex}
          onClick={() => onSelectIndex(selectedIndex + 1)}
        >
          ›
        </button>
        {!compact && latest}
        <label className={styles.zoom}>
          <span>Show </span>
          <select aria-label="Time range to show" value={preset ?? 'custom'} onChange={(event) => zoom(event.target.value)}>
            {preset === undefined && <option value="custom">Custom</option>}
            {SPANS.filter(({ ms }) => ms < spanOf(extent)).map(({ label, ms }) => (
              <option key={ms} value={ms}>
                {label}
              </option>
            ))}
            <option value="all">All</option>
          </select>
        </label>
        {!compact && <CopyLinkButton hash={shareHash} />}
      </div>

      {jumping && compact && (
        <div className={styles.controls}>
          {latest}
          <CopyLinkButton hash={shareHash} />
        </div>
      )}
      {jumping && (
        <JumpForm
          moments={moments}
          initialMs={moment.chartMs}
          onJump={(index) => {
            onSelectIndex(index)
            setJumping(false)
          }}
          onCancel={() => setJumping(false)}
        />
      )}

      <div className={styles.timeline}>
        <button
          type="button"
          className={styles.play}
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play through this range'}
          onClick={onTogglePlay}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d={playing ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M4 2l10 6-10 6z'} />
          </svg>
        </button>
        <button type="button" aria-label="Earlier" title="Earlier" disabled={start <= extent.start} onClick={() => shift(-1)}>
          «
        </button>
        <div
          ref={track}
          className={styles.track}
          role="slider"
          tabIndex={0}
          aria-label="Selected time"
          aria-valuemin={start}
          aria-valuemax={end}
          aria-valuenow={moment.chartMs}
          aria-valuetext={formatMoment(moment)}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            selectAt(event)
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) selectAt(event)
          }}
        >
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {outages.map((outage) => {
              const width = Math.max(x(outage.end) - x(outage.start), MIN_BAND_WIDTH)
              const middle = (x(outage.start) + x(outage.end)) / 2
              return (
                <rect
                  key={outage.start}
                  className={styles.outage}
                  data-band={outage.kind}
                  x={middle - width / 2}
                  width={width}
                  height={HEIGHT}
                />
              )
            })}
            {gaps.map((gap) => (
              <rect key={gap.start} className={styles.gap} x={x(gap.start)} width={x(gap.end) - x(gap.start)} height={HEIGHT} />
            ))}
            {area && <path className={styles.area} d={area} />}
            {line && <path className={styles.line} d={line} />}
          </svg>
          {points.length > 0 && (
            <span className={styles.peak}>
              Max {numberFormat.format(peak)} {peak === 1 ? 'customer' : 'customers'}
            </span>
          )}
          {playing && <div ref={playhead} className={styles.playhead} />}
          <div className={styles.cursor} style={{ left: `${(x(moment.chartMs) / WIDTH) * 100}%` }} />
        </div>
        <button type="button" aria-label="Later" title="Later" disabled={end >= extent.end} onClick={() => shift(1)}>
          »
        </button>
      </div>
      <div className={styles.ticks} aria-hidden="true">
        {timeTicks(range, compact ? 4 : 7).map((ms) => (
          <span key={ms} style={{ left: `${(x(ms) / WIDTH) * 100}%` }}>
            {tickLabel(ms)}
          </span>
        ))}
      </div>
    </div>
  )
}

interface JumpFormProps {
  moments: Moment[]
  initialMs: number
  onJump: (index: number) => void
  onCancel: () => void
}

// Says which update a typed time will really go to before going there.
function JumpForm({ moments, initialMs, onJump, onCancel }: JumpFormProps) {
  const [draft, setDraft] = useState(() => formatMinute(initialMs))
  const ms = new Date(draft).getTime()
  const index = Number.isNaN(ms) ? null : nearestMomentIndex(moments, ms)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (index !== null) onJump(index)
  }
  return (
    <form
      className={styles.jump}
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <label>
        Go to (Eastern time){' '}
        <input
          type="datetime-local"
          autoFocus
          value={draft}
          min={formatMinute(moments[0].chartMs)}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <button type="submit" disabled={index === null}>
        Go
      </button>
      <span aria-live="polite">
        {index === null ? 'Enter a date and time.' : `Nearest update: ${formatChartMs(moments[index].chartMs)}`}
      </span>
    </form>
  )
}
