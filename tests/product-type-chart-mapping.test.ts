// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChartConfiguration } from 'chart.js'
import { createProductTypeChart } from '../app/inventory/product-type-chart'

const chartMock = vi.hoisted(() => {
  type Configuration = ChartConfiguration<'bar', number[], string>
  const constructed = vi.fn()
  const instances: MockChart[] = []
  class MockChart {
    static register = vi.fn()
    ctx = {}
    data: Configuration['data']
    options: NonNullable<Configuration['options']>
    update = vi.fn()
    destroy = vi.fn()
    constructor(canvas: HTMLCanvasElement, configuration: Configuration) {
      constructed(canvas, configuration)
      this.data = configuration.data
      this.options = configuration.options!
      instances.push(this)
    }
  }
  return { Chart: MockChart, constructed, instances }
})

vi.mock('chart.js', () => ({
  Chart: chartMock.Chart,
  BarController: {},
  BarElement: {},
  CategoryScale: {},
  LinearScale: {},
}))

beforeEach(() => {
  chartMock.constructed.mockClear()
  chartMock.instances.length = 0
})

describe('product-type-chart adapter mapping', () => {
  it.each([false, true])(
    'creates the actual adapter with mapped data and reducedMotion=%s',
    (reducedMotion) => {
      const canvas = document.createElement('canvas')
      const chart = createProductTypeChart(canvas, {
        groups: [
          { type: 'System units', count: 7 },
          { type: 'Monitors', count: 2 },
        ],
        label: 'Products',
        locale: 'en',
        reducedMotion,
      })
      expect(chartMock.constructed).toHaveBeenCalledExactlyOnceWith(canvas, {
        type: 'bar',
        data: {
          labels: ['System units', 'Monitors'],
          datasets: [
            {
              label: 'Products',
              data: [7, 2],
              backgroundColor: '#497f20',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          locale: 'en',
          animation: reducedMotion ? false : { duration: 180 },
          events: [],
          scales: {
            x: { ticks: { autoSkip: false } },
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      })
      const instance = chartMock.instances[0]!
      expect(instance.update).not.toHaveBeenCalled()
      expect(instance.destroy).not.toHaveBeenCalled()
      chart.destroy()
      expect(instance.destroy).toHaveBeenCalledExactlyOnceWith()
    },
  )

  it.each([false, true])(
    'replaces data, locale and motion on the existing chart (initial reducedMotion=%s)',
    (reducedMotion) => {
      const chart = createProductTypeChart(document.createElement('canvas'), {
        groups: [
          { type: 'Monitors', count: 2 },
          { type: 'System units', count: 7 },
        ],
        label: 'Products',
        locale: 'en',
        reducedMotion,
      })
      const instance = chartMock.instances[0]!
      chart.update({
        groups: [
          { type: 'System units', count: 3 },
          { type: 'Accessories', count: 0 },
          { type: 'Monitors', count: 5 },
        ],
        label: 'Продуктів',
        locale: 'uk',
        reducedMotion: !reducedMotion,
      })
      expect(instance.data).toEqual({
        labels: ['System units', 'Accessories', 'Monitors'],
        datasets: [
          {
            label: 'Продуктів',
            data: [3, 0, 5],
            backgroundColor: '#497f20',
          },
        ],
      })
      expect(instance.options.locale).toBe('uk')
      expect(instance.options.animation).toEqual(
        reducedMotion ? { duration: 180 } : false,
      )
      expect(instance.update).toHaveBeenNthCalledWith(
        1,
        reducedMotion ? undefined : 'none',
      )

      chart.update({
        groups: [],
        label: 'Продуктов',
        locale: 'ru',
        reducedMotion,
      })
      expect(instance.data).toEqual({
        labels: [],
        datasets: [
          { label: 'Продуктов', data: [], backgroundColor: '#497f20' },
        ],
      })
      expect(instance.options.locale).toBe('ru')
      expect(instance.options.animation).toEqual(
        reducedMotion ? false : { duration: 180 },
      )
      expect(instance.update).toHaveBeenNthCalledWith(
        2,
        reducedMotion ? 'none' : undefined,
      )
      expect(instance.update).toHaveBeenCalledTimes(2)
      expect(chartMock.constructed).toHaveBeenCalledTimes(1)
      expect(instance.destroy).not.toHaveBeenCalled()
      chart.destroy()
      expect(instance.destroy).toHaveBeenCalledExactlyOnceWith()
    },
  )
})
