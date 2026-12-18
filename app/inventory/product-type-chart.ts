import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
} from 'chart.js'
import type { ProductTypeCount } from './overview'

Chart.register(BarController, BarElement, CategoryScale, LinearScale)

export interface ChartInput {
  groups: ProductTypeCount[]
  label: string
  locale: string
  reducedMotion: boolean
}
export interface ProductChart {
  update(input: ChartInput): void
  destroy(): void
}

// This module is loaded only from the widget's mounted browser lifecycle.
export function createProductTypeChart(
  canvas: HTMLCanvasElement,
  input: ChartInput,
): ProductChart {
  const data = (value: ChartInput) => ({
    labels: value.groups.map((group) => group.type),
    datasets: [
      {
        label: value.label,
        data: value.groups.map((group) => group.count),
        backgroundColor: '#497f20',
      },
    ],
  })
  let chart: Chart<'bar', number[], string> | undefined
  try {
    chart = new Chart(canvas, {
      type: 'bar',
      data: data(input),
      options: {
        responsive: true,
        maintainAspectRatio: false,
        locale: input.locale,
        animation: input.reducedMotion ? false : { duration: 180 },
        // The complete equivalent is the adjacent semantic text summary.
        events: [],
        scales: {
          x: { ticks: { autoSkip: false } },
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    })
    if (!chart.ctx) throw new Error('Canvas context unavailable')
    const instance = chart
    return {
      update(value) {
        instance.data = data(value)
        instance.options.locale = value.locale
        instance.options.animation = value.reducedMotion
          ? false
          : { duration: 180 }
        instance.update(value.reducedMotion ? 'none' : undefined)
      },
      destroy: () => instance.destroy(),
    }
  } catch (error) {
    // Constructor failures may register a partially initialized instance.
    // A context-less instance is registered with canvas=null, so getChart(canvas)
    // cannot find it. Prefer the returned instance; lookup covers constructor throws.
    ;(chart ?? Chart.getChart(canvas))?.destroy()
    throw error
  }
}
