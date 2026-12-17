import { getQuery } from 'h3'
import { baselineProducts } from '../database/baseline.mjs'
import { getDatabase } from '../database/client.mjs'
import { readProducts } from '../database/inventory.mjs'
import { apiHandler, fail, requireSession } from '../utils/api'

const knownTypes = new Set(baselineProducts.map((product) => product.type))

export default apiHandler(async (event) => {
  await requireSession(event)
  const query = getQuery(event)
  if (
    Object.keys(query).some((key) => key !== 'type') ||
    (query.type !== undefined &&
      (typeof query.type !== 'string' || !knownTypes.has(query.type)))
  )
    fail(400, 'INVALID_PRODUCT_TYPE')
  // One committed snapshot supplies both the selected rows and current chart data.
  const all = await readProducts(getDatabase())
  const counts = new Map<string, number>()
  for (const product of all)
    counts.set(product.type, (counts.get(product.type) ?? 0) + 1)
  const types = [...counts.keys()].sort()
  return {
    products:
      query.type === undefined
        ? all
        : all.filter((product) => product.type === query.type),
    types,
    countsByType: types.map((type) => ({ type, count: counts.get(type)! })),
  }
})
