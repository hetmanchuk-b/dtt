import { getQuery, setResponseStatus } from 'h3'
import { parseProductCreation } from '../../../../shared/product-creation.mjs'
import { getDatabase } from '../../../database/client.mjs'
import { createProduct } from '../../../database/inventory.mjs'
import {
  apiHandler,
  fail,
  orderId,
  readJsonObject,
  requireSameOrigin,
  requireSession,
} from '../../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  await requireSession(event)
  const id = orderId(event)
  if (Object.keys(getQuery(event)).length) fail(400, 'INVALID_QUERY')
  const body = await readJsonObject(event, 8192)
  if (!parseProductCreation(body)) fail(400, 'INVALID_BODY')
  const created = await createProduct(getDatabase(), id, body)
  if (!created) fail(404, 'ORDER_NOT_FOUND')
  setResponseStatus(event, 201)
  return created
})
