import { formatHash, type Page, type ViewState } from '../lib/viewState'
import styles from './Header.module.css'

const PAGES: { page: Page; label: string }[] = [
  { page: 'overview', label: 'Overview' },
  { page: 'outages', label: 'Outages' },
  { page: 'explore', label: 'Explore' },
]

// Moving between pages keeps the selected time.
export function Header({ view }: { view: ViewState }) {
  return (
    <header className={styles.header} data-page={view.page}>
      <img src="favicon.svg" alt="" className={styles.logo} />
      <h1>AES Ohio Outage Tracker</h1>
      <nav className={styles.nav} aria-label="Pages">
        {PAGES.map(({ page, label }) => (
          <a
            key={page}
            href={formatHash({ page, time: view.time, range: page === view.page ? view.range : null, incident: null })}
            aria-current={page === view.page ? 'page' : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
    </header>
  )
}
