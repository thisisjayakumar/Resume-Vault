import { withApi, queryParam } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { ValidationError } from './_shared/domain/errors'

export const handler = withApi({ methods: ['GET'] }, async ({ event, ip, container }) => {
  const publicId = queryParam(event, 'publicId')
  if (!publicId) throw new ValidationError('publicId is required')
  const status = await container.rateLimitService.check(`download:${publicId}:${ip}`)
  return jsonResponse(
    200,
    {
      remainingAttempts: status.remainingAttempts,
      locked: status.locked,
      timeRemaining: status.timeRemaining,
    },
    {},
    'GET, OPTIONS',
  )
})
