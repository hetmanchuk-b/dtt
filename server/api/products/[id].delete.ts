import { getDatabase } from '../../database/client.mjs'
import { deleteProduct } from '../../database/inventory.mjs'
import {
  apiHandler,
  fail,
  productId,
  requireSameOrigin,
  requireSession,
} from '../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  await requireSession(event)
  const order = await deleteProduct(getDatabase(), productId(event))
  if (!order) fail(404, 'PRODUCT_NOT_FOUND')
  return { deleted: true, order }
})
