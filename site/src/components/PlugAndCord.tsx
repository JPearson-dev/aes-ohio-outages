import { useEffect, useRef, useState } from 'react'
import plugUrl from '../assets/plug.svg'
import { collarRidges, wovenCord } from '../lib/cord'
import styles from './PlugAndCord.module.css'

const COLLAR = collarRidges()

// The logo's plug, with a cord that winds down beside the page to the footer.
// Only for looks, and only where there's room.
export function PlugAndCord() {
  const column = useRef<HTMLDivElement>(null)
  // 0 while it's hidden.
  const [height, setHeight] = useState(0)
  useEffect(() => {
    if (!column.current) return
    const observer = new ResizeObserver(([entry]) => setHeight(Math.round(entry.contentRect.height)))
    observer.observe(column.current)
    return () => observer.disconnect()
  }, [])
  const cord = height > 0 ? wovenCord(height) : null

  return (
    <div ref={column} className={styles.column} aria-hidden="true">
      <img className={styles.plug} src={plugUrl} alt="" />
      {/* On top, since it covers the plug's own short cord. */}
      {cord && (
        <svg className={styles.cord} viewBox={`0 0 208 ${height}`}>
          <path className={styles.line} d={cord.line} strokeWidth={cord.width} />
          <path className={styles.dark} d={cord.dark} />
          <path className={styles.darkest} d={cord.darkest} />
          {/* The collar where the cord goes in, in the logo's own coordinates. */}
          <g transform="translate(100 110) rotate(-30) scale(0.2402) translate(-512 -512)">
            <path className={styles.ridges} d={COLLAR} />
          </g>
        </svg>
      )}
    </div>
  )
}
