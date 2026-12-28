import { describe, expect, it } from 'vitest'
import { clampCenter } from './mapLimits'

const BOUNDS: [[number, number], [number, number]] = [
  [-85, 39],
  [-83, 41],
]

describe('clampCenter', () => {
  it('leaves a center inside the bounds alone', () => {
    expect(clampCenter({ lng: -84.2, lat: 39.8 }, BOUNDS)).toEqual([-84.2, 39.8])
  })

  it('stops at the edge on just the axis that is out of bounds', () => {
    expect(clampCenter({ lng: -90, lat: 39.8 }, BOUNDS)).toEqual([-85, 39.8])
    expect(clampCenter({ lng: -84.2, lat: 45 }, BOUNDS)).toEqual([-84.2, 41])
  })

  it('stops at the corner when both axes are out of bounds', () => {
    expect(clampCenter({ lng: 0, lat: 0 }, BOUNDS)).toEqual([-83, 39])
  })
})
