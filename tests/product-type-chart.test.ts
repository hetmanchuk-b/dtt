// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { Chart } from 'chart.js'
import { createProductTypeChart } from '../app/inventory/product-type-chart'

afterEach(() => vi.restoreAllMocks())
it('destroys context-less Chart.js instances on every failed render/retry', () => {
  const before = Object.keys(Chart.instances)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const canvas = document.createElement('canvas')
  for (let retry = 0; retry < 3; retry++) {
    expect(() =>
      createProductTypeChart(canvas, {
        groups: [{ type: 'Monitors', count: 2 }],
        label: 'Products',
        locale: 'en',
        reducedMotion: true,
      }),
    ).toThrow('Canvas context unavailable')
    expect(Object.keys(Chart.instances)).toEqual(before)
    expect(Chart.getChart(canvas)).toBeUndefined()
  }
})
