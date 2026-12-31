import type { ChartType, Plugin } from 'chart.js'

export interface MomentMarkerOptions {
  at?: number
}

declare module 'chart.js' {
  interface PluginOptionsByType<TType extends ChartType> {
    momentMarker?: MomentMarkerOptions
  }
}

export const MOMENT_MARKER_COLOR = '#CC79A7'

// Draws a vertical line at options.plugins.momentMarker.at - the selected
// moment, as an x value on a time scale (see Moment.chartMs).
export const momentMarker: Plugin<'line', MomentMarkerOptions> = {
  id: 'momentMarker',
  afterDatasetsDraw(chart, _args, options) {
    if (options.at === undefined) return
    const { ctx, chartArea, scales } = chart
    const x = scales.x.getPixelForValue(options.at)
    if (x < chartArea.left || x > chartArea.right) return
    ctx.save()
    ctx.strokeStyle = MOMENT_MARKER_COLOR
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, chartArea.top)
    ctx.lineTo(x, chartArea.bottom)
    ctx.stroke()
    ctx.restore()
  },
}
