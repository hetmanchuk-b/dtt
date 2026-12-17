import { demoUser } from '../../auth/tokens.mjs'
import { apiHandler, requireSession } from '../../utils/api'

export default apiHandler(async (event) => {
  const session = await requireSession(event)
  return { user: demoUser, expiresAt: session.expiresAt }
})
