import { getDatabase } from '../../database/client.mjs'
import { readOrder } from '../../database/inventory.mjs'
import { apiHandler, fail, orderId, requireSession } from '../../utils/api'

export default apiHandler(async (event) => {
  await requireSession(event)
  const order = await readOrder(getDatabase(), orderId(event))
  if (!order) fail(404, 'ORDER_NOT_FOUND')
  return { order }
})
