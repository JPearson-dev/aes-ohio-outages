import { useEffect, useRef, useState } from 'react'
import { biggestMassChange, massChangeSize, type MassChange } from './estimates'

// Updates can go by several at a time while playing, each too quick to read.
const HOLD_MS = 2000

// The mass change to mention at the selected moment. While playing, it's held
// long enough to read, and includes those in updates that were skipped.
export function useMassChange(changes: MassChange[], selectedIndex: number, playing: boolean): MassChange | null {
  const [held, setHeld] = useState<MassChange | null>(null)
  const showing = useRef<MassChange | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lastIndex = useRef(selectedIndex)

  useEffect(() => {
    const show = (change: MassChange | null) => {
      clearTimeout(timer.current)
      showing.current = change
      setHeld(change)
      if (change) timer.current = setTimeout(() => show(null), HOLD_MS)
    }
    const passed = playing ? biggestMassChange(changes, lastIndex.current, selectedIndex) : null
    lastIndex.current = selectedIndex
    if (!playing) {
      if (showing.current) show(null)
    } else if (passed && (!showing.current || massChangeSize(passed) > massChangeSize(showing.current))) {
      show(passed)
    }
  }, [changes, selectedIndex, playing])
  useEffect(() => () => clearTimeout(timer.current), [])

  return playing ? held : (changes.find(({ index }) => index === selectedIndex) ?? null)
}
