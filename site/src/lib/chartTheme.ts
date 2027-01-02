// Chart colors for light and dark. Charts are drawn rather than styled, so CSS
// can't switch them.
import { Chart } from 'chart.js'
import { currentTheme, onThemeChange, type Theme } from './theme'

// Axis labels and gridlines. Chart.js only has them for light pages.
const AXES: Record<Theme, { color: string; borderColor: string }> = {
  light: { color: '#666', borderColor: 'rgba(0, 0, 0, 0.1)' },
  dark: { color: '#9198a1', borderColor: 'rgba(255, 255, 255, 0.13)' },
}

// Okabe-Ito colorblind-safe palette, ordered cool -> warm so bigger buckets
// read as more severe. Dark has dimmer versions of the bright ones, since they
// glare there. Dimming makes the yellow and amber look alike, so those are kept
// apart, which only matters with more buckets than the default.
export const BUCKET_COLORS: Record<Theme, string[]> = {
  light: ['#56B4E9', '#0072B2', '#009E73', '#F0E442', '#E69F00', '#D55E00', '#CC79A7', '#000000'],
  dark: ['#45A3D6', '#0072B2', '#009E73', '#AD9F1C', '#C04A00', '#C070A0', '#CC8800', '#8B949E'],
}

// For each of the heartbeat chart's lines, and the text on its axis.
export const HEARTBEAT_COLORS = {
  light: {
    customers: { line: '#E69F00', text: '#ce9c2d' },
    incidents: { line: '#0072B2', text: '#2d7daa' },
    avg: { line: '#009E73', text: '#00785a' },
  },
  dark: {
    customers: { line: '#CC8800', text: '#c2902a' },
    incidents: { line: '#0072B2', text: '#4a9fd0' },
    avg: { line: '#009E73', text: '#2fae88' },
  },
}

// Call once, before any chart is drawn.
export function followTheme() {
  // Functions, since a chart keeps its own copy of the defaults it starts with.
  Chart.defaults.color = () => AXES[currentTheme()].color
  Chart.defaults.borderColor = () => AXES[currentTheme()].borderColor
  onThemeChange(() => {
    for (const chart of Object.values(Chart.instances)) chart.update('none')
  })
}
