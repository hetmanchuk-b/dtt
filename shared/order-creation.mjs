export const orderTitleMaxLength = 255
export const orderDescriptionMaxLength = 2000

/** Calendar days map to UTC midnight, including years below 0100.
 * @param {unknown} value
 */
export function orderCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  if (year < 1 || month < 1 || month > 12 || day < 1) return null
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (day > days[month - 1]) return null
  return `${value}T00:00:00.000Z`
}

/** PostgreSQL text cannot contain NUL or unpaired UTF-16 surrogates.
 * @param {unknown} value
 * @param {number} maxLength
 */
function normalizedText(value, maxLength) {
  if (
    typeof value !== 'string' ||
    value.includes('\u0000') ||
    /[\uD800-\uDFFF]/u.test(value)
  )
    return null
  const text = value.trim()
  return text.length <= maxLength ? text : null
}

/** Strict public creation body; IDs and products are never client-assigned.
 * Length limits count UTF-16 code units, matching HTML maxlength.
 * @param {unknown} value
 */
export function parseOrderCreation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = /** @type {Record<string, unknown>} */ (value)
  if (
    Object.keys(body).some(
      (key) => !['title', 'description', 'date'].includes(key),
    )
  )
    return null
  const title = normalizedText(body.title, orderTitleMaxLength)
  const description = normalizedText(
    Object.hasOwn(body, 'description') ? body.description : '',
    orderDescriptionMaxLength,
  )
  const date = orderCalendarDate(body.date)
  if (!title || description === null || date === null) return null
  return { title, description, date }
}
