import { describe, expect, it } from 'vitest'
import { wovenCord } from './cord'

const points = (path: string) => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])

describe('wovenCord', () => {
  it.each([700, 1630, 4000])('reaches from the plug to the bottom at %i px, within its column', (height) => {
    const { line, width, dark, darkest } = wovenCord(height)
    const middle = points(line)
    expect(middle[0]).toEqual([135.5, 171.5])
    expect(middle.at(-1)).toEqual([120, height])
    for (const [x, y] of [...points(dark), ...points(darkest)]) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(208)
      expect(y).toBeLessThanOrEqual(height + width / 2)
    }
  })

  it('has more stitches, not longer ones, when taller', () => {
    const stitches = (height: number) => wovenCord(height).dark.split('Z').length
    expect(stitches(3000)).toBeGreaterThan(1.5 * stitches(1500))
  })
})
