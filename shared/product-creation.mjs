import { orderCalendarDate } from './order-creation.mjs'

export const productTypes = Object.freeze(['Monitors', 'Laptops', 'Keyboards'])
export const titleMaxLength = 255

/** @param {unknown} value
 * @param {string[]} keys
 * @returns {value is Record<string, unknown>}
 */
function exactObject(value, keys) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  )
}

/** Exact independent price, bounded by PostgreSQL bigint minor units.
 * @param {unknown} value
 */
export function productMoney(value) {
  if (
    typeof value !== 'string' ||
    value.length > 20 ||
    value.trim() !== value ||
    !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)
  )
    return null
  const [whole, fraction = ''] = value.split('.')
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (minor > 9223372036854775807n) return null
  return { value: `${whole}.${fraction.padEnd(2, '0')}`, minor: String(minor) }
}

/** Strict public body: owner, IDs, photo and creation timestamp are server-owned.
 * Title length counts UTF-16 units, matching HTML maxlength. Warranty stays a
 * calendar day; normalized price and minor-unit values are strings, never Number.
 * @param {unknown} value
 */
export function parseProductCreation(value) {
  if (
    !exactObject(value, [
      'title',
      'type',
      'serialNumber',
      'isNew',
      'guarantee',
      'price',
    ])
  )
    return null
  const { title, type, serialNumber, isNew, guarantee, price } = value
  if (
    typeof title !== 'string' ||
    title.includes('\u0000') ||
    /[\uD800-\uDFFF]/u.test(title) ||
    !title.trim() ||
    title.trim().length > titleMaxLength ||
    typeof type !== 'string' ||
    !productTypes.includes(type) ||
    typeof serialNumber !== 'number' ||
    !Number.isInteger(serialNumber) ||
    serialNumber < 0 ||
    serialNumber > 2147483647 ||
    (isNew !== 0 && isNew !== 1) ||
    !exactObject(guarantee, ['start', 'end']) ||
    !exactObject(price, ['USD', 'UAH'])
  )
    return null
  const { start, end } = guarantee
  if (
    typeof start !== 'string' ||
    typeof end !== 'string' ||
    start.length !== 10 ||
    end.length !== 10 ||
    !orderCalendarDate(start) ||
    !orderCalendarDate(end) ||
    end < start
  )
    return null
  const usd = productMoney(price.USD)
  const uah = productMoney(price.UAH)
  if (!usd || !uah) return null
  return {
    title: title.trim(),
    type,
    serialNumber,
    isNew,
    guarantee: { start, end },
    price: { USD: usd.value, UAH: uah.value },
    minor: { USD: usd.minor, UAH: uah.minor },
  }
}
