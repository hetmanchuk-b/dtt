import { describe, expect, it } from 'vitest'
import {
  parseProductCreation,
  productMoney,
  productSerial,
  productSerialMaxLength,
  productTypes,
  titleMaxLength,
} from '../shared/product-creation.mjs'

const valid = {
  title: '  New product  ',
  type: 'Monitors',
  serialNumber: '0',
  isNew: 1,
  guarantee: { start: '2028-02-29', end: '2028-02-29' },
  price: { USD: '1.2', UAH: '0' },
}

describe('product creation contract', () => {
  it('normalizes exact independent prices and title, preserving string serials and numeric condition and calendar days', () => {
    expect(parseProductCreation(valid)).toEqual({
      ...valid,
      title: 'New product',
      price: { USD: '1.20', UAH: '0.00' },
      minor: { USD: '120', UAH: '0' },
    })
    expect(productTypes).toEqual(['Monitors', 'Laptops', 'Keyboards'])
    for (const type of productTypes)
      expect(parseProductCreation({ ...valid, type })).not.toBeNull()
    expect(
      parseProductCreation({ ...valid, serialNumber: '2147483647', isNew: 0 }),
    ).not.toBeNull()
    expect(
      parseProductCreation({
        ...valid,
        title: ` ${'ї'.repeat(titleMaxLength)} `,
      })?.title,
    ).toHaveLength(titleMaxLength)
    expect(
      parseProductCreation({ ...valid, title: '💻 Україна 日本語' })?.title,
    ).toBe('💻 Україна 日本語')
  })

  it.each([
    null,
    undefined,
    [],
    'text',
    1,
    true,
    {},
    ...Object.keys(valid).map((key) =>
      Object.fromEntries(
        Object.entries(valid).filter(([name]) => name !== key),
      ),
    ),
    ...[
      'id',
      'order',
      'orderId',
      'photo',
      'date',
      'specification',
      'extra',
    ].map((key) => ({ ...valid, [key]: 'untrusted' })),
    ...[
      null,
      1,
      [],
      {},
      '',
      ' \n\t ',
      '\u0000',
      '\uD800',
      '\uDC00',
      'a'.repeat(256),
      '💻'.repeat(128),
    ].map((title) => ({ ...valid, title })),
    ...[
      null,
      [],
      {},
      '',
      'Other',
      'monitors',
      'Monitors ',
      'Monitors\u0000',
    ].map((type) => ({ ...valid, type })),
    ...[null, true, 0, 1, [], {}, -1, 1.5, 2147483648, NaN, Infinity].map(
      (serialNumber) => ({ ...valid, serialNumber }),
    ),
    ...[null, true, false, '0', '1', 2, -1, [], {}].map((isNew) => ({
      ...valid,
      isNew,
    })),
    ...[
      null,
      [],
      {},
      'dates',
      { start: valid.guarantee.start },
      { ...valid.guarantee, extra: true },
    ].map((guarantee) => ({ ...valid, guarantee })),
    ...[null, [], {}, 'price', { USD: '1' }, { ...valid.price, EUR: '1' }].map(
      (price) => ({ ...valid, price }),
    ),
  ])('rejects missing, unknown or wrongly typed fields: %j', (body) => {
    expect(parseProductCreation(body)).toBeNull()
  })
})

describe('product serial identifiers', () => {
  it.each([
    ['ABC', 'ABC'],
    ['SN-001-A', 'SN-001-A'],
    ['00001234', '00001234'],
    ['0', '0'],
    ['2147483648', '2147483648'],
    ['90071992547409931234567890', '90071992547409931234567890'],
    [' \t\nSN  001-A\u00a0 ', 'SN  001-A'],
    ['я'.repeat(255), 'я'.repeat(255)],
    ['💻'.repeat(127) + 'A', '💻'.repeat(127) + 'A'],
    [' ' + '1'.repeat(255) + ' ', '1'.repeat(255)],
  ])('preserves text and trims only edges: %j', (input, serial) => {
    expect(productSerialMaxLength).toBe(255)
    expect(productSerial(input)).toBe(serial)
    expect(
      parseProductCreation({ ...valid, serialNumber: input })?.serialNumber,
    ).toBe(serial)
  })

  it.each([
    undefined,
    null,
    true,
    false,
    0,
    1,
    -1,
    1.5,
    NaN,
    Infinity,
    [],
    {},
    '',
    ' \t\n\u00a0',
    'x'.repeat(256),
    '💻'.repeat(128),
    '\u0000',
    'A\u0000B',
    '\uD800',
    '\uDC00',
    'A\uD800B',
    '\uD800💻',
    '💻\uDC00',
  ])(
    'rejects non-string, empty, oversized or invalid Unicode serial: %j',
    (serialNumber) => {
      expect(productSerial(serialNumber)).toBeNull()
      expect(parseProductCreation({ ...valid, serialNumber })).toBeNull()
    },
  )
})

describe('product creation exact money', () => {
  it.each([
    ['0', '0.00', '0'],
    ['0.0', '0.00', '0'],
    ['0.00', '0.00', '0'],
    ['1', '1.00', '100'],
    ['1.2', '1.20', '120'],
    ['1.23', '1.23', '123'],
    ['90071992547409.93', '90071992547409.93', '9007199254740993'],
    ['92233720368547758.07', '92233720368547758.07', '9223372036854775807'],
  ])('accepts %s without floating-point rounding', (input, value, minor) => {
    expect(productMoney(input)).toEqual({ value, minor })
    for (const currency of ['USD', 'UAH'])
      expect(
        parseProductCreation({
          ...valid,
          price: { ...valid.price, [currency]: input },
        })?.minor[currency as 'USD' | 'UAH'],
      ).toBe(minor)
  })

  it.each([
    null,
    undefined,
    0,
    1.23,
    NaN,
    true,
    [],
    {},
    '',
    ' ',
    ' 1',
    '1 ',
    '1\n',
    '01',
    '00.00',
    '-0',
    '-1',
    '+1',
    '.5',
    '1.',
    '1.234',
    '1e2',
    '1E2',
    '1,23',
    'NaN',
    'Infinity',
    '0x10',
    '1\u0000',
    '92233720368547758.08',
    '92233720368547759',
    '9'.repeat(1000),
  ])('rejects noncanonical/out-of-range money: %j', (input) => {
    expect(productMoney(input)).toBeNull()
    for (const currency of ['USD', 'UAH'])
      expect(
        parseProductCreation({
          ...valid,
          price: { ...valid.price, [currency]: input },
        }),
      ).toBeNull()
  })
})

describe('product creation warranty calendar', () => {
  it.each([
    '0001-01-01',
    '0099-12-31',
    '0400-02-29',
    '2000-02-29',
    '9999-12-31',
  ])('preserves %s as a real calendar day', (day) => {
    expect(
      parseProductCreation({ ...valid, guarantee: { start: day, end: day } })
        ?.guarantee,
    ).toEqual({ start: day, end: day })
  })
  it('accepts the entire warranty range but rejects reversed endpoints', () => {
    expect(
      parseProductCreation({
        ...valid,
        guarantee: { start: '0001-01-01', end: '9999-12-31' },
      }),
    ).not.toBeNull()
    expect(
      parseProductCreation({
        ...valid,
        guarantee: { start: '2028-03-01', end: '2028-02-29' },
      }),
    ).toBeNull()
  })
  it.each([
    null,
    20280229,
    [],
    {},
    '0000-01-01',
    '10000-01-01',
    '1900-02-29',
    '2027-02-29',
    '2028-02-30',
    '2028-04-31',
    '2028-00-01',
    '2028-13-01',
    '2028-01-00',
    '2028-01-32',
    '2028-1-01',
    '2028-01-1',
    '2028-01-01\n',
    ' 2028-01-01',
    '2028-01-01T00:00:00Z',
  ])('rejects invalid start or end %j', (day) => {
    for (const key of ['start', 'end'])
      expect(
        parseProductCreation({
          ...valid,
          guarantee: { ...valid.guarantee, [key]: day },
        }),
      ).toBeNull()
  })
})
