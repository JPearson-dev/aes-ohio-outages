import { describe, expect, it } from 'vitest'
import { findOutages } from './outages'

const QUARTER = 15 * 60_000
const points = (...values: number[]) => values.map((value, i) => ({ ms: i * QUARTER, value }))
const spans = (...values: number[]) => findOutages(points(...values)).map(({ start, end }) => [start / QUARTER, end / QUARTER])

describe('findOutages', () => {
  it('spans the time around a large enough peak until it sinks back to near zero', () => {
    expect(spans(5, 199, 200, 2500, 900, 200, 199, 5)).toEqual([[2, 5]])
  })

  it('ignores peaks that are too small', () => {
    expect(spans(0, 1999, 1000, 0)).toEqual([])
  })

  it('measures the peak and customer-hours', () => {
    const [outage] = findOutages(points(0, 1000, 3000, 1000, 0))
    expect(outage).toMatchObject({ peak: 3000, peakMs: 2 * QUARTER, customerHours: 1000 })
  })

  it('starts a new outage at a new large spike', () => {
    expect(spans(0, 5000, 2000, 1000, 1500, 4000, 500, 0)).toEqual([
      [1, 3],
      [3, 6],
    ])
  })

  it("doesn't split one that grows in steps, or wobbles", () => {
    expect(spans(0, 3000, 2500, 6000, 5000, 7500, 0)).toEqual([[1, 5]])
    expect(spans(0, 5000, 2000, 3500, 1000, 2500, 0)).toEqual([[1, 5]])
  })

  it('calls it major by customer-hours, not by length or peak alone', () => {
    const kinds = (...values: number[]) => findOutages(points(...values)).map(({ kind }) => kind)
    expect(kinds(0, 3000, 0)).toEqual(['smaller'])
    expect(kinds(0, 15_000, 0)).toEqual(['smaller'])
    expect(kinds(0, 3000, ...Array<number>(12).fill(500), 0)).toEqual(['smaller'])
    expect(kinds(0, 15_000, 15_000, 15_000, 15_000, 0)).toEqual(['major'])
  })

  it('tells the one still going on from the rest', () => {
    const ongoing = (...values: number[]) => findOutages(points(...values)).map((outage) => outage.ongoing)
    expect(ongoing(0, 3000, 0, 3000, 500)).toEqual([false, true])
    expect(ongoing(0, 5000, 1000, 4000)).toEqual([false, true])
    expect(ongoing(0, 3000, 199)).toEqual([false])
  })

  it('says when missing data hides the start or end', () => {
    const [cutOff] = findOutages(points(3000, 2000))
    expect(cutOff).toMatchObject({ startKnown: false, endKnown: false })
    const [afterGap] = findOutages([{ ms: 0, value: 0 }, ...points(0, 0, 0, 3000, 0).slice(3)])
    expect(afterGap).toMatchObject({ startKnown: false, endKnown: true })
  })
})
