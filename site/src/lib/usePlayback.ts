import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { lastMomentIndexBy, type MomentSelection } from './moments'
import { spanOf, type TimeRange } from './timeRange'

// However long the range is.
const PLAY_MS = 30_000
// Long ranges have far more updates than there are frames, and each one
// redraws the map and chart, so show no more than about ten a second.
const MIN_STEP_MS = 100
// After a pause between frames, such as from switching tabs, carry on from
// where it was instead of jumping ahead.
const MAX_FRAME_MS = 250
// Updates are far enough apart to see the playhead move between them on ranges
// up to this long. On longer ones it's only shown when it's this far from the
// cursor, which is where data is missing.
const SHORT_RANGE_MS = 2 * 24 * 60 * 60_000
const APART_PX = 10

export interface Playback {
  playing: boolean
  toggle: () => void
  // How much of the data's time passes each second.
  msPerSecond: number
  // For an element to move smoothly along the bar while playing, by its left
  // style. The selected moment moves in steps, and stops where data is missing.
  playhead: RefObject<HTMLDivElement | null>
  // Where that is, as a chart x value. Null when not playing.
  position: RefObject<number | null>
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
  const position = useRef<number | null>(null)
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
    const lastIndex = lastMomentIndexBy(all, end)
    // The first in the range, which can begin between two.
    let firstIndex = lastMomentIndexBy(all, start)
    if (all[firstIndex].chartMs < start && firstIndex < lastIndex) firstIndex++
    const clock = {
      position: Math.max(
        playbackStart(all[latest.current.selectedIndex].chartMs, all[lastIndex].chartMs, { start, end }),
        all[firstIndex].chartMs,
      ),
      previousFrame: performance.now(),
      previousStep: -Infinity,
      frame: 0,
    }

    position.current = clock.position

    const select = (index: number) => {
      if (index === chosen.current) return
      chosen.current = index
      onSelectIndex(index)
    }
    const onFrame = (now: number) => {
      // The first frame's time can be from just before playback started. Going
      // back even slightly would select the update before.
      const elapsed = Math.min(Math.max(now - clock.previousFrame, 0), MAX_FRAME_MS)
      clock.position += (elapsed / PLAY_MS) * (end - start)
      clock.previousFrame = now
      position.current = clock.position
      if (playhead.current) {
        const fraction = Math.min((clock.position - start) / (end - start), 1)
        playhead.current.style.left = `${fraction * 100}%`
        const ahead = (clock.position - all[chosen.current].chartMs) / (end - start)
        const apart = ahead * (playhead.current.parentElement?.clientWidth ?? 0) >= APART_PX
        playhead.current.toggleAttribute('data-near', end - start > SHORT_RANGE_MS && !apart)
      }
      if (clock.position >= all[lastIndex].chartMs) {
        select(lastIndex)
        setPlayingRange(null)
        return
      }
      // The latest one reached, as soon as it is, so that the cursor lands on
      // the playhead and is never ahead of it.
      const index = lastMomentIndexBy(all, clock.position)
      if (index !== chosen.current && now - clock.previousStep >= MIN_STEP_MS) {
        clock.previousStep = now
        select(index)
      }
      clock.frame = requestAnimationFrame(onFrame)
    }
    clock.frame = requestAnimationFrame(onFrame)
    return () => {
      cancelAnimationFrame(clock.frame)
      position.current = null
    }
  }, [playing, start, end, onSelectIndex])

  const toggle = useCallback(() => setPlayingRange((was) => (was === rangeKey ? null : rangeKey)), [rangeKey])
  return { playing, toggle, msPerSecond: range ? (spanOf(range) / PLAY_MS) * 1000 : 0, playhead, position }
}
