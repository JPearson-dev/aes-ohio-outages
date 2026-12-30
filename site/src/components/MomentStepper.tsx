import { formatMoment, type Moment, type MomentSelection } from '../lib/moments'
import styles from './MomentStepper.module.css'

// Previous / next / latest controls for the page's selected moment.
export function MomentStepper({ moments, selectedIndex, onSelectIndex }: MomentSelection) {
  const moment = moments[selectedIndex] as Moment | undefined
  if (!moment) return null
  const latestIndex = moments.length - 1

  return (
    <div className={styles.stepper}>
      <button
        type="button"
        aria-label="Previous moment"
        disabled={selectedIndex === 0}
        onClick={() => onSelectIndex(selectedIndex - 1)}
      >
        ◀
      </button>
      <span className={styles.momentLabel}>{formatMoment(moment)}</span>
      <button
        type="button"
        aria-label="Next moment"
        disabled={selectedIndex === latestIndex}
        onClick={() => onSelectIndex(selectedIndex + 1)}
      >
        ▶
      </button>
      <button type="button" disabled={selectedIndex === latestIndex} onClick={() => onSelectIndex(latestIndex)}>
        Latest
      </button>
    </div>
  )
}
