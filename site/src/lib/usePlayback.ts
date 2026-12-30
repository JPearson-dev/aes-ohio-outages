import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { nearestMomentIndex, type MomentSelection } from './moments'
import { spanOf, type TimeRange } from './timeRange'

// However long the range is.
const PLAY_MS = 30_000
// Long ranges have far more updates than there are frames, and each one
// redraws the map and chart, so show no more than about ten a second.
const MIN_STEP_MS = 100
// After a pause between frames, such as from switching tabs, carry on from
// where it was instead of jumping ahead.
const MAX_FRAME_MS = 250

export interface Playback {
  playing: boolean
  toggle: () => void
  // How much of the data's time passes each second.
  msPerSecond: number
  // For an element to move smoothly along the bar while playing, by its left
  // style. The selected moment moves in steps, and stops where data is missing.
  playhead: RefObject<HTMLDivElement | null>
}

// Where to start: from the cursor, or over again if it's at the end.
export function playbackStart(selectedMs: number, lastMs: number, { start }: TimeRange): number {
  return selectedMs >= lastMs ? start : selectedMs
}

// Moves the selected moment through the range at a steady pace, then stops at
// its end. Anything else that changes the moment or the range stops it too.
export function usePlayback({ moments, selectedIndex, onSelectIndex }: MomentSelection, range: TimeRange | null): Playback {
  // The range being played, so that changing it stops playback.
  const [playingRange, setPlayingRange] = useState<string | null>(null)
  // The index playback last chose, to tell its changes from the viewer's.
  const chosen = useRef(selectedIndex)
  const playhead = useRef<HTMLDivElement>(null)
  const start = range?.start ?? 0
  const end = range?.end ?? 0
  const rangeKey = `${start}-${end}`
  const playing = playingRange === rangeKey

  // Read when playback starts, without restarting it on every step.
  const latest = useRef({ moments, selectedIndex })
  useEffect(() => {
    latest.current = { moments, selectedIndex }
  })

  useEffect(() => {
    if (selectedIndex !== chosen.current) setPlayingRange(null)
    chosen.current = selectedIndex
  }, [selectedIndex])

  useEffect(() => {
    if (!playing) return
    const all = latest.current.moments
    // The nearest moment to the end can be just past it.
    let lastIndex = nearestMomentIndex(all, end)
    if (all[lastIndex].chartMs > end && lastIndex > 0) lastIndex--
    const clock = {
      position: playbackStart(all[latest.current.selectedIndex].chartMs, all[lastIndex].chartMs, { start, end }),
      previousFrame: performance.now(),
      previousStep: -Infinity,
      frame: 0,
    }

    const select = (index: number) => {
      if (index === chosen.current) return
      chosen.current = index
      onSelectIndex(index)
    }
    const onFrame = (now: number) => {
      clock.position += (Math.min(now - clock.previousFrame, MAX_FRAME_MS) / PLAY_MS) * (end - start)
      clock.previousFrame = now
      if (playhead.current) {
        const fraction = Math.min((clock.position - start) / (end - start), 1)
        playhead.current.style.left = `${fraction * 100}%`
      }
      if (clock.position >= all[lastIndex].chartMs) {
        select(lastIndex)
        setPlayingRange(null)
        return
      }
      if (now - clock.previousStep >= MIN_STEP_MS) {
        clock.previousStep = now
        const index = nearestMomentIndex(all, clock.position)
        select(all[index].chartMs < start && index < lastIndex ? index + 1 : index)
      }
      clock.frame = requestAnimationFrame(onFrame)
    }
    clock.frame = requestAnimationFrame(onFrame)
    return () => cancelAnimationFrame(clock.frame)
  }, [playing, start, end, onSelectIndex])

  const toggle = useCallback(() => setPlayingRange((was) => (was === rangeKey ? null : rangeKey)), [rangeKey])
  return { playing, toggle, msPerSecond: range ? (spanOf(range) / PLAY_MS) * 1000 : 0, playhead }
}
