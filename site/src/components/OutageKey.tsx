import styles from './OutageKey.module.css'

// What the background colors on the timelines mean.
export function OutageKey() {
  return (
    <p className={styles.key}>
      Background:
      <span data-band="major">major outage</span>
      <span data-band="smaller">smaller outage</span>
      <span data-band="gap">missing data</span>
    </p>
  )
}
