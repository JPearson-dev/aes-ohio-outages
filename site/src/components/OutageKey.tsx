import styles from './OutageKey.module.css'

// What the background colors on the timelines mean.
export function OutageKey() {
  return (
    <p className={styles.key}>
      Background:
      <span data-band="major">Major outage</span>
      <span data-band="smaller">Smaller outage</span>
      <span data-band="gap">Missing data</span>
    </p>
  )
}
