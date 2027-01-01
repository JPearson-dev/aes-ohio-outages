import type { ChartType, Plugin } from 'chart.js'
import type { DataGap } from './dataGaps'

export interface DataGapsOptions {
  gaps?: DataGap[]
}

declare module 'chart.js' {
  interface PluginOptionsByType<TType extends ChartType> {
    dataGaps?: DataGapsOptions
  }
}

// Shades stretches with no data, faintly: on the all-time charts, only gaps of
// several hours are wide enough to notice.
export const dataGapBands: Plugin<'line', DataGapsOptions> = {
  id: 'dataGaps',
  beforeDatasetsDraw(chart, _args, options) {
    const { ctx, chartArea, scales } = chart
    ctx.save()
    ctx.fillStyle = 'rgb(128 128 128 / 25%)'
    for (const { start, end } of options.gaps ?? []) {
      const left = Math.max(scales.x.getPixelForValue(start), chartArea.left)
      const right = Math.min(scales.x.getPixelForValue(end), chartArea.right)
      if (right > left) ctx.fillRect(left, chartArea.top, right - left, chartArea.height)
    }
    ctx.restore()
  },
}
