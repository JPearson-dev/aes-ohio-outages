import type { Plugin } from 'chart.js'

// Draws a vertical line through the point the tooltip is about, for charts
// whose tooltip lists everything at one x.
export const hoverLine: Plugin<'line'> = {
  id: 'hoverLine',
  afterDatasetsDraw(chart) {
    const x = chart.tooltip?.opacity ? chart.getActiveElements()[0]?.element.x : undefined
    if (x === undefined) return
    const { ctx, chartArea } = chart
    ctx.save()
    ctx.strokeStyle = getComputedStyle(chart.canvas).color
    ctx.globalAlpha = 0.6
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, chartArea.top)
    ctx.lineTo(x, chartArea.bottom)
    ctx.stroke()
    ctx.restore()
  },
}
