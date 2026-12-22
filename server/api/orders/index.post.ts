import { getQuery, setResponseStatus } from 'h3'
import { parseOrderCreation } from '../../../shared/order-creation.mjs'
import { getDatabase } from '../../database/client.mjs'
import { createOrder } from '../../database/inventory.mjs'
import {
  apiHandler,
  fail,
  readJsonObject,
  requireSameOrigin,
  requireSession,
} from '../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  await requireSession(event)
  if (Object.keys(getQuery(event)).length) fail(400, 'INVALID_QUERY')
  // Enough for the bounded fields in UTF-8 or JSON-escaped Unicode.
  const body = await readJsonObject(event, 16384)
  if (!parseOrderCreation(body)) fail(400, 'INVALID_BODY')
  const order = await createOrder(getDatabase(), body)
  setResponseStatus(event, 201)
  return { order }
})
