import { withApi, parseJsonBody, queryParam } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { corsHeaders } from './_shared/cors'
import { parseOrError, resumeUpdateSchema } from './_shared/validate'
import { UnauthorizedError, ValidationError } from './_shared/domain/errors'

export const handler = withApi(
  { methods: ['GET', 'PATCH', 'DELETE'], auth: 'required' },
  async ({ event, actor, container }) => {
    if (!actor) throw new UnauthorizedError()
    const resumeId = queryParam(event, 'id')
    if (!resumeId) throw new ValidationError('Resume id is required')

    if (event.httpMethod === 'GET') {
      const resume = await container.resumeService.getResume(actor.userId, resumeId)
      return jsonResponse(200, { resume }, {}, 'GET, PATCH, DELETE, OPTIONS')
    }

    if (event.httpMethod === 'PATCH') {
      const parsed = parseOrError(resumeUpdateSchema, parseJsonBody(event))
      if (!parsed.ok) throw new ValidationError(parsed.message)
      const resume = await container.resumeService.updateResume(actor.userId, resumeId, parsed.data)
      return jsonResponse(200, { resume }, {}, 'GET, PATCH, DELETE, OPTIONS')
    }

    await container.resumeService.deleteResume(actor.userId, resumeId)
    return {
      statusCode: 204,
      headers: corsHeaders('GET, PATCH, DELETE, OPTIONS'),
      body: '',
    }
  },
)
