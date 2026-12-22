import { getDatabase } from '../../database/client.mjs'
import { readProduct } from '../../database/inventory.mjs'
import { apiHandler, fail, productId, requireSession } from '../../utils/api'

export default apiHandler(async (event) => {
  await requireSession(event)
  const product = await readProduct(getDatabase(), productId(event))
  if (!product) fail(404, 'PRODUCT_NOT_FOUND')
  return { product }
})
