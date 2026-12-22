import { describe, expect, it } from 'vitest'
import {
  baselineOrders,
  baselineProducts,
  placeholderPhoto,
} from '../server/database/baseline.mjs'
import { moneyValue } from '../server/database/inventory.mjs'
import { readFile } from 'node:fs/promises'
import { productPhotoAfterError } from '../shared/product-photo.mjs'

describe('inventory baseline and exact money representation', () => {
  it('preserves the reference fields, membership and one empty order', () => {
    expect(baselineOrders).toHaveLength(6)
    expect(baselineProducts).toHaveLength(20)
    expect(new Set(baselineProducts.map((product) => product.type)).size).toBe(
      3,
    )
    expect(
      baselineOrders.filter(
        (order) =>
          !baselineProducts.some((product) => product.order === order.id),
      ),
    ).toHaveLength(1)
    expect(baselineProducts.map((product) => product.serialNumber)).toEqual(
      Array.from({ length: 20 }, (_, index) => String(1234 + index)),
    )
    for (const product of baselineProducts) {
      expect(Object.keys(product).sort()).toEqual(
        [
          'id',
          'serialNumber',
          'isNew',
          'photo',
          'title',
          'type',
          'specification',
          'guarantee',
          'price',
          'order',
          'date',
        ].sort(),
      )
      expect(baselineOrders.some((order) => order.id === product.order)).toBe(
        true,
      )
      expect(product.date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
      expect(product.guarantee.start).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(product.guarantee.end >= product.guarantee.start).toBe(true)
      expect(product.price.map((price) => price.symbol)).toEqual(['USD', 'UAH'])
      expect(
        product.price.reduce((sum, price) => sum + price.isDefault, 0),
      ).toBe(1)
    }
  })

  it('formats exact money including amounts unsafe for Number', () => {
    expect(moneyValue('0')).toBe('0.00')
    expect(moneyValue('1')).toBe('0.01')
    expect(moneyValue('110')).toBe('1.10')
    expect(moneyValue('900719925474099301')).toBe('9007199254740993.01')
    for (const invalid of ['-1', '1.1', 'NaN', '1e2', '']) {
      expect(() => moneyValue(invalid)).toThrow()
    }
  })

  it('ships a local placeholder instead of broken reference image paths', async () => {
    expect(
      baselineProducts.every((product) => product.photo === placeholderPhoto),
    ).toBe(true)
    expect(await readFile(`public${placeholderPhoto}`, 'utf8')).toContain(
      '<svg',
    )
    expect(productPhotoAfterError('/missing-photo.jpg')).toBe(placeholderPhoto)
    expect(productPhotoAfterError(placeholderPhoto)).toBeUndefined()
  })
})
