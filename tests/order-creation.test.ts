import { describe, expect, it } from 'vitest'
import {
  orderCalendarDate,
  orderDescriptionMaxLength,
  orderTitleMaxLength,
  parseOrderCreation,
} from '../shared/order-creation.mjs'

const valid = { title: 'New order', date: '2028-02-29' }

describe('order creation body contract', () => {
  it('trims text, defaults omitted description and maps the day to UTC midnight', () => {
    expect(parseOrderCreation({ ...valid, title: '  New order\n' })).toEqual({
      title: 'New order',
      description: '',
      date: '2028-02-29T00:00:00.000Z',
    })
    expect(
      parseOrderCreation({ ...valid, description: '\t Details \n' })
        ?.description,
    ).toBe('Details')
    expect(
      parseOrderCreation({ ...valid, description: '  ' })?.description,
    ).toBe('')
  })

  it('accepts exact normalized text bounds and Unicode, including supplementary characters', () => {
    expect(
      parseOrderCreation({
        title: ` ${'я'.repeat(orderTitleMaxLength)} `,
        description: 'ї'.repeat(orderDescriptionMaxLength),
        date: valid.date,
      }),
    ).not.toBeNull()
    expect(
      parseOrderCreation({ ...valid, title: '💻 Україна 日本語' })?.title,
    ).toBe('💻 Україна 日本語')
    expect(parseOrderCreation({ ...valid, title: 'a'.repeat(256) })).toBeNull()
    expect(parseOrderCreation({ ...valid, title: '💻'.repeat(128) })).toBeNull()
    expect(
      parseOrderCreation({ ...valid, description: 'a'.repeat(2001) }),
    ).toBeNull()
  })

  it.each([
    null,
    [],
    'text',
    12,
    true,
    {},
    { ...valid, title: '' },
    { ...valid, title: ' \n\t ' },
    { ...valid, title: null },
    { ...valid, title: 1 },
    { ...valid, title: ['title'] },
    { ...valid, title: {} },
    { ...valid, description: null },
    { ...valid, description: false },
    { ...valid, description: [] },
    { ...valid, description: undefined },
    { ...valid, id: 7 },
    { ...valid, products: [] },
    { ...valid, productCount: 0 },
    { ...valid, totals: { USD: '0.00' } },
    { ...valid, extra: true },
    { ...valid, title: 'NUL\u0000' },
    { ...valid, description: '\u0000' },
    { ...valid, title: '\uD800' },
    { ...valid, description: '\uDC00' },
    { title: valid.title },
    { ...valid, date: null },
    { ...valid, date: 20280229 },
    { ...valid, date: ['2028-02-29'] },
  ])('rejects malformed/extra/client-owned fields: %j', (body) => {
    expect(parseOrderCreation(body)).toBeNull()
  })
})

describe('order creation calendar day', () => {
  it.each([
    '0001-01-01',
    '0099-12-31',
    '0100-02-28',
    '0400-02-29',
    '1900-02-28',
    '2000-02-29',
    '2028-02-29',
    '9999-12-31',
  ])('preserves %s without timezone or 0..99 year coercion', (day) => {
    expect(orderCalendarDate(day)).toBe(`${day}T00:00:00.000Z`)
    expect(new Date(orderCalendarDate(day)!).toISOString()).toBe(
      `${day}T00:00:00.000Z`,
    )
  })
  it.each([
    '0000-01-01',
    '10000-01-01',
    '-001-01-01',
    '1900-02-29',
    '2100-02-29',
    '2027-02-29',
    '2028-02-30',
    '2028-04-31',
    '2028-00-01',
    '2028-13-01',
    '2028-01-00',
    '2028-01-32',
    '2028-1-01',
    '2028-01-1',
    '2028-01-01T00:00:00Z',
    ' 2028-01-01',
    '2028-01-01 ',
    '2028-01-01\n',
  ])('rejects impossible or noncanonical day %s', (day) => {
    expect(orderCalendarDate(day)).toBeNull()
    expect(parseOrderCreation({ ...valid, date: day })).toBeNull()
  })
})
