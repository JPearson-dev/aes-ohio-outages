/**
 * What this site is, and what its data can and can't say. The details behind
 * these are in docs/schema.md and docs/estimates.md.
 */
import { ExternalLink } from '../components/ExternalLink'
import { PlugAndCord } from '../components/PlugAndCord'
import { AES_OUTAGE_MAP_URL, AES_OUTAGE_PHONE, AES_REPORT_URL, GITHUB_URL } from '../config'
import styles from './AboutPage.module.css'

export function AboutPage() {
  return (
    <div className={styles.layout}>
      <article className={styles.page}>
        <h2>About This Site</h2>
        <p>AES Ohio's outage map only shows what's happening now. This site saves a copy of its outage numbers every 15 minutes, so you can look at past outages and see how they evolved.</p>
        <p>It's a community project, not affiliated with AES Ohio or any other electric company. All of the outage data comes from AES Ohio's public map.</p>

        <section className={styles.notice}>
          <h3>
            <svg className={styles.noticeIcon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 10.5v5.5M12 7.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            If your power is out
          </h3>
          <ul>
            <li><ExternalLink href={AES_REPORT_URL}>Report it to AES Ohio online</ExternalLink>, or call them at <a href={AES_OUTAGE_PHONE.href}>{AES_OUTAGE_PHONE.label}</a>.</li>
            <li>See the <ExternalLink href={AES_OUTAGE_MAP_URL}>official outage map</ExternalLink> for the latest information.</li>
            <li>Stay away from fallen power lines and report them to AES Ohio. In an emergency, call 911.</li>
          </ul>
        </section>

        <h3>What the numbers mean</h3>
        <ul>
          <li><strong>Incident:</strong> one entry on AES Ohio's list. We assume each is caused by one problem, but one customer might be affected by multiple successive incidents. A storm can cause hundreds of incidents.</li>
          <li><strong>Customer:</strong> AES Ohio doesn't define it, but it's probably an account or a meter. It isn't the number of people without power.</li>
          <li><strong>Outage:</strong> on this site, a period in which thousands of customers lacked power, usually for many hours. We detect these from the data; they aren't labeled by AES Ohio.</li>
        </ul>

        <h3>What's missing</h3>
        <ul>
          <li>Anything before September 5, 2026, when we started saving the numbers.</li>
          <li>Incidents that began and ended between two updates. Roughly a quarter of incidents only show up in one 15 minute snapshot, so a very rough guess is that 1 in 8 incidents is handled between updates to their map.</li>
          <li>Occasional updates can be missed for a variety of reasons, including map maintenance by AES and resource availability on our cloud host, GitHub. The charts mark these in gray.</li>
          <li>The cause of an incident. It's not in the data.</li>
        </ul>

        <h3>What's approximate</h3>
        <ul>
          <li><strong>Locations:</strong> AES Ohio shifts them on purpose, to protect privacy. We show each incident where it was first reported, unless AES Ohio really moves it, and never work out a more exact spot. Please don't try to either.</li>
          <li><strong>Restoration estimates:</strong> these are AES Ohio's, not ours. Many receive default estimates, a few hours from their start. They're often pushed back if the incident is still active and the estimated time has passed.</li>
          <li><strong>When power came back:</strong> we only know when an incident left the list of incidents, to within 15 minutes. That usually means the issue was fixed, but some appear to be merged into another incident.</li>
          <li><strong>Totals:</strong> AES Ohio's own total leaves out incidents it gives no county for, so the map sometimes shows slightly more.</li>
        </ul>

        <h3>How current it is</h3>
        <ul>
          <li>The totals over time are usually less than 20 minutes old. AES updates its data at :05, :20, :35, and :50 every hour, then we request a copy a few minutes later.</li>
          <li>Everything about individual incidents, including the Explore page, is updated about once a day.</li>
        </ul>

        <h3>Learn more</h3>
        <p>
          The <ExternalLink href={GITHUB_URL}>code and data</ExternalLink> are public. The{' '}
          <ExternalLink href={`${GITHUB_URL}/blob/main/docs/schema.md`}>data notes</ExternalLink> explain all of this in more detail, and you can{' '}
          <ExternalLink href={`${GITHUB_URL}/issues`}>report a problem with this site</ExternalLink> there too.
        </p>
      </article>
      <PlugAndCord />
    </div>
  )
}
