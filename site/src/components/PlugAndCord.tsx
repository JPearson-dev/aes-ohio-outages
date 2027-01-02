import { useEffect, useRef, useState } from 'react'
import plugUrl from '../assets/plug.svg'
import { wovenCord } from '../lib/cord'
import styles from './PlugAndCord.module.css'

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
          <defs>
            {/* Let the first dark stitches emerge only after the sleeve. */}
            <linearGradient id="cord-weave-fade" x1="135.5" y1="171.5" x2="150" y2="196.5" gradientUnits="userSpaceOnUse">
              <stop offset="0.45" stopColor="black" />
              <stop offset="0.9" stopColor="white" />
            </linearGradient>
            <mask id="cord-weave-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="208" height={height}>
              <rect width="208" height={height} fill="url(#cord-weave-fade)" />
            </mask>
          </defs>
          <path className={styles.line} d={cord.line} strokeWidth={cord.width} />
          <path className={styles.dark} d={cord.dark} />
          <path className={styles.darkest} d={cord.darkest} mask="url(#cord-weave-mask)" />
          {/* A soft strain relief, in the logo's own coordinates. */}
          <defs>
            <linearGradient id="cord-sleeve" x1="0" y1="740" x2="0" y2="930" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#967024" />
              <stop offset="0.2" stopColor="#967024" />
              <stop offset="0.65" stopColor="#806020" />
              <stop offset="1" stopColor="#806020" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g transform="translate(100 110) rotate(-30) scale(0.2402) translate(-512 -512)">
            <path fill="url(#cord-sleeve)" d="M424 700 C428 741 452 782 461 842 C465 879 468 910 470 930 L554 930 C556 910 559 879 563 842 C567 792 568 730 608 700 Z" />
          </g>
        </svg>
      )}
    </div>
  )
}
