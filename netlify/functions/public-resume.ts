import { withApi, queryParam } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { ValidationError } from './_shared/domain/errors'

export const handler = withApi({ methods: ['GET'] }, async ({ event, container }) => {
  const publicId = queryParam(event, 'publicId')
  if (!publicId) throw new ValidationError('publicId is required')
  const resume = await container.resumeService.getPublicResume(publicId)
  return jsonResponse(200, { resume }, {}, 'GET, OPTIONS')
})
