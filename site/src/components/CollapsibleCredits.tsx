/**
 * Remembers that the viewer collapsed the map's credits, so they don't have to
 * again on every visit. The (i) button to reopen them always stays.
 *
 * MapLibre always starts with them open and has no option or event for this,
 * so it watches the class MapLibre uses. If a later version renames it, the
 * credits just go back to starting open.
 */
import { useEffect } from 'react'
import { useMap } from '@vis.gl/react-maplibre'

const STORAGE_KEY = 'map-credits-collapsed-at'
// They're credit owed to the map's sources, so they come back now and then.
const REMEMBER_MS = 7 * 24 * 60 * 60_000

// Storage can be blocked, in which case nothing is remembered.
function wasCollapsedRecently(): boolean {
  try {
    const age = Date.now() - Number(localStorage.getItem(STORAGE_KEY) ?? 0)
    return age >= 0 && age < REMEMBER_MS
  } catch {
    return false
  }
}

function remember(collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(STORAGE_KEY, String(Date.now()))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Not remembered.
  }
}

// Goes inside the Map.
export function CollapsibleCredits() {
  const { current: map } = useMap()

  useEffect(() => {
    const credits = map?.getContainer().querySelector('.maplibregl-ctrl-attrib')
    if (!credits) return
    const isOpen = () => credits.classList.contains('maplibregl-compact-show')
    // MapLibre opens them once there's something to credit. Any change after
    // that is the viewer's: the button, or dragging the map, which collapses
    // them too.
    let wasOpen: boolean | null = null
    const update = () => {
      if (!credits.classList.contains('maplibregl-compact')) return
      if (wasOpen === null) {
        if (wasCollapsedRecently()) credits.classList.remove('maplibregl-compact-show')
      } else if (isOpen() !== wasOpen) {
        remember(!isOpen())
      }
      wasOpen = isOpen()
    }
    update()
    // Runs before the browser next paints, so they don't flash open.
    const observer = new MutationObserver(update)
    observer.observe(credits, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [map])

  return null
}
