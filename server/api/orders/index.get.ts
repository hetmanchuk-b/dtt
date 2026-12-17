import { getQuery } from 'h3'
import { getDatabase } from '../../database/client.mjs'
import { readOrders } from '../../database/inventory.mjs'
import { apiHandler, fail, requireSession } from '../../utils/api'

export default apiHandler(async (event) => {
  await requireSession(event)
  if (Object.keys(getQuery(event)).length) fail(400, 'INVALID_QUERY')
  return { orders: await readOrders(getDatabase()) }
})
