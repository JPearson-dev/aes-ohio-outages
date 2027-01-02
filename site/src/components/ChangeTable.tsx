import { useState } from 'react'
import { changesBetween, type Amount, type ChangeKind, type Changes } from '../lib/estimates'
import styles from './ChangeTable.module.css'

const numberFormat = new Intl.NumberFormat('en-US')

// Whether each is a turn for the worse or better. Gaining or losing an
// estimate isn't clearly either.
const INCIDENT_KINDS: { kind: ChangeKind; tone?: 'worse' | 'better' }[] = [
  { kind: 'new', tone: 'worse' },
  { kind: 'gone', tone: 'better' },
  { kind: 'grew', tone: 'worse' },
  { kind: 'shrank', tone: 'better' },
]
const ESTIMATE_KINDS: typeof INCIDENT_KINDS = [
  { kind: 'added' },
  { kind: 'removed' },
  { kind: 'later', tone: 'worse' },
  { kind: 'earlier', tone: 'better' },
]

interface ChangeTableProps {
  changes: Map<number, Changes>
  selectedIndex: number
  playing: boolean
  metric: keyof Amount
}

// What changed in the selected update. Every number is always there, faded
// when it's zero, so nothing moves as time passes.
export function ChangeTable({ changes, selectedIndex, playing, metric }: ChangeTableProps) {
  // Playing can skip updates, so then it's everything since the last one shown.
  const [shown, setShown] = useState({ index: selectedIndex, after: selectedIndex - 1 })
  if (shown.index !== selectedIndex) {
    setShown({ index: selectedIndex, after: selectedIndex > shown.index ? shown.index : selectedIndex - 1 })
  }
  const sum = changesBetween(changes, playing ? shown.after : selectedIndex - 1, selectedIndex)

  const row = (label: string, kinds: typeof INCIDENT_KINDS) => (
    <tr>
      <th scope="row">{label}</th>
      {kinds.map(({ kind, tone }) => {
        const count = sum[kind][metric]
        return (
          <td key={kind} data-tone={count > 0 ? tone : 'none'}>
            <b>{numberFormat.format(count)}</b>
            {/* A quarter of an em, to keep them together. */}
            {'\u2005'}
            <span>{kind}</span>
          </td>
        )
      })}
    </tr>
  )
  return (
    <table className={styles.changes} aria-label="Changes since the update before">
      <tbody>
        {row(metric === 'incidents' ? 'Incidents' : 'Customers', INCIDENT_KINDS)}
        {row('Estimates', ESTIMATE_KINDS)}
      </tbody>
    </table>
  )
}
