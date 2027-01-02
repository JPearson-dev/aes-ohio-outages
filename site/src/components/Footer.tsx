import { AES_OUTAGE_MAP_URL, GITHUB_URL, SITE_ROOT } from '../config'
import { formatHash, type ViewState } from '../lib/viewState'
import styles from './Footer.module.css'

export function Footer({ view }: { view: ViewState }) {
  return (
    <footer className={styles.footer}>
      <p>
        Data from AES Ohio. This is a community project, not affiliated with AES Ohio or any other electric company.
      </p>
      <p>
        <a href={AES_OUTAGE_MAP_URL}>Official outage map</a>
        {' · '}
        {/* Keeps the selected time, like the links in the header. */}
        <a
          href={formatHash({ page: 'about', time: view.time, range: null, incident: null })}
          aria-current={view.page === 'about' ? 'page' : undefined}
        >
          About
        </a>
        {' · '}
        <a href={GITHUB_URL}>Source</a>
        {' · '}
        <a href={`${SITE_ROOT}/THIRD-PARTY-NOTICES.txt`}>Credits</a>
      </p>
    </footer>
  )
}
