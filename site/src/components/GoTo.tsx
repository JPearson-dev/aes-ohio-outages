/**
 * Opens from the time bar, to go to a date and time or to an incident by its
 * ID. Each says what it will really go to before going there.
 */
import { useId, useMemo, useState, type ClipboardEvent, type FormEvent } from 'react'
import { findIncident, parseIncidentId, parsePastedTime } from '../lib/goTo'
import { formatChartMs } from '../lib/incidentHistory'
import { formatMinute, formatMoment, nearestMomentIndex, type MomentSelection } from '../lib/moments'
import type { HistoryDbState } from '../lib/useHistoryDb'
import styles from './TimeBar.module.css'

interface GoToProps extends MomentSelection {
  dbState: HistoryDbState
  // Opens an incident, at a moment it can be seen.
  onGoToIncident: (id: number, index: number) => void
  onClose: () => void
}

export function GoTo({ dbState, moments, selectedIndex, onSelectIndex, onGoToIncident, onClose }: GoToProps) {
  return (
    <div
      className={styles.goTo}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <TimeForm
        moments={moments}
        // Only to start with: the draft is the viewer's from then on.
        initialMs={moments[selectedIndex].chartMs}
        onGo={(index) => {
          onSelectIndex(index)
          onClose()
        }}
      />
      <IncidentForm
        dbState={dbState}
        moments={moments}
        selectedIndex={selectedIndex}
        onGo={(id, index) => {
          onGoToIncident(id, index)
          onClose()
        }}
      />
    </div>
  )
}

interface TimeFormProps {
  moments: MomentSelection['moments']
  initialMs: number
  onGo: (index: number) => void
}

function TimeForm({ moments, initialMs, onGo }: TimeFormProps) {
  const inputId = useId()
  const [draft, setDraft] = useState(() => formatMinute(initialMs))
  const [unreadable, setUnreadable] = useState(false)
  const ms = new Date(draft).getTime()
  const index = Number.isNaN(ms) ? null : nearestMomentIndex(moments, ms)

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (index !== null) onGo(index)
  }
  // Browsers ignore pasting into date fields, or only take their own format,
  // and copy just the selected part, if anything.
  const onPaste = (event: ClipboardEvent) => {
    event.preventDefault()
    const pasted = parsePastedTime(event.clipboardData.getData('text'), Number.isNaN(ms) ? initialMs : ms)
    setUnreadable(pasted === null)
    if (pasted !== null) setDraft(formatMinute(pasted))
  }
  const onCopy = (event: ClipboardEvent) => {
    if (index === null) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', formatMoment({ ...moments[index], chartMs: ms }))
  }

  let status = 'Enter a date and time.'
  if (unreadable) status = "Couldn't find a time in what you pasted."
  else if (index !== null) status = `Nearest update: ${formatChartMs(moments[index].chartMs)}`

  return (
    <form onSubmit={onSubmit}>
      <label htmlFor={inputId}>
        <span className={styles.extra}>Go to </span>time<span className={styles.extra}> (Eastern)</span>
      </label>
      <input
        id={inputId}
        type="datetime-local"
        autoFocus
        value={draft}
        min={formatMinute(moments[0].chartMs)}
        onChange={(event) => {
          setDraft(event.target.value)
          setUnreadable(false)
        }}
        onPaste={onPaste}
        onCopy={onCopy}
      />
      <button type="submit" disabled={index === null}>
        Go
      </button>
      <span aria-live="polite">{status}</span>
    </form>
  )
}

interface IncidentFormProps {
  dbState: HistoryDbState
  moments: MomentSelection['moments']
  selectedIndex: number
  onGo: (id: number, index: number) => void
}

function IncidentForm({ dbState, moments, selectedIndex, onGo }: IncidentFormProps) {
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const id = parseIncidentId(draft)
  const found = useMemo(
    () => (dbState.status === 'ready' && id !== null ? findIncident(dbState.db, id, moments, selectedIndex) : null),
    [dbState, id, moments, selectedIndex],
  )
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (found) onGo(found.id, found.index)
  }

  let status = ''
  if (found) status = found.summary
  else if (draft.trim() !== '') status = 'No incident with that ID.'

  return (
    <form onSubmit={onSubmit}>
      <label htmlFor={inputId}>
        <span className={styles.extra}>or </span>incident<span className={styles.extra}> ID</span>
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        size={10}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="submit" disabled={!found}>
        Go
      </button>
      <span aria-live="polite">{status}</span>
    </form>
  )
}
