import { describe, expect, it } from 'vitest'
import { playbackStart } from './usePlayback'

describe('playbackStart', () => {
  it('carries on from the cursor, or starts over from the end', () => {
    const range = { start: 100, end: 200 }
    expect(playbackStart(150, 195, range)).toBe(150)
    expect(playbackStart(195, 195, range)).toBe(100)
  })
})
