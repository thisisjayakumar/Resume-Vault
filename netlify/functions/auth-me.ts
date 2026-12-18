import { withApi } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { UnauthorizedError } from './_shared/domain/errors'

export const handler = withApi({ methods: ['GET'], auth: 'required' }, async ({ actor, container }) => {
  if (!actor) throw new UnauthorizedError()
  const user = await container.authService.getMe(actor.userId)
  return jsonResponse(200, { user }, {}, 'GET, OPTIONS')
})
