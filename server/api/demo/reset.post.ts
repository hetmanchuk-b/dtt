import { getDatabase } from '../../database/client.mjs'
import { resetDemo } from '../../database/demo.mjs'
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
  const body = await readJsonObject(event)
  if (body.confirm !== true || Object.keys(body).length !== 1)
    fail(400, 'RESET_CONFIRMATION_REQUIRED')
  await resetDemo(getDatabase())
  return { restored: true }
})
