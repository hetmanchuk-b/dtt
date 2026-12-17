import { getDatabase } from '../../database/client.mjs'
import { deleteOrder } from '../../database/inventory.mjs'
import {
  apiHandler,
  fail,
  orderId,
  requireSameOrigin,
  requireSession,
} from '../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  await requireSession(event)
  if (!(await deleteOrder(getDatabase(), orderId(event))))
    fail(404, 'ORDER_NOT_FOUND')
  return { deleted: true }
})
