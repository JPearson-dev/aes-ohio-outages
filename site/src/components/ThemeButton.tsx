import { switchTheme, useTheme } from '../lib/theme'
import styles from './ThemeButton.module.css'

export function ThemeButton() {
  const label = `Switch to ${useTheme() === 'dark' ? 'light' : 'dark'} mode`
  return (
    <button type="button" className={styles.button} onClick={switchTheme} aria-label={label} title={label}>
      {/* Half moon, half sun. */}
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="4.5" />
        <path className={styles.dark} d="M10 5.5a4.5 4.5 0 0 0 0 9z" />
        <path d="M10 1v2M16.4 3.6 15 5M19 10h-2M16.4 16.4 15 15M10 19v-2" />
      </svg>
    </button>
  )
}
