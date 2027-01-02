import styles from './ExternalLink.module.css'

interface ExternalLinkProps {
  href: string
  children: string
}

// A link that leaves the site, with an icon that says so. It opens in the same
// tab, like any other link.
export function ExternalLink({ href, children }: ExternalLinkProps) {
  // The icon stays on the same line as the last word.
  const lastWord = children.lastIndexOf(' ') + 1
  return (
    <a href={href}>
      {children.slice(0, lastWord)}
      <span className={styles.keep}>
        {children.slice(lastWord)}
        <svg className={styles.icon} viewBox="0 0 12 12" role="img" aria-label="(another site)">
          <path d="M4.5 1.5h-3v9h9v-3M7 1h4v4M11 1 5.5 6.5" />
        </svg>
      </span>
    </a>
  )
}
