import { withApi, parseJsonBody } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { parseOrError, resumeCreateSchema } from './_shared/validate'
import { UnauthorizedError, ValidationError } from './_shared/domain/errors'

export const handler = withApi(
  { methods: ['GET', 'POST'], auth: 'required' },
  async ({ event, actor, container }) => {
    if (!actor) throw new UnauthorizedError()

    if (event.httpMethod === 'GET') {
      const resumes = await container.resumeService.listResumes(actor.userId)
      return jsonResponse(200, { resumes }, {}, 'GET, POST, OPTIONS')
    }

    const parsed = parseOrError(resumeCreateSchema, parseJsonBody(event))
    if (!parsed.ok) throw new ValidationError(parsed.message)
    const resume = await container.resumeService.createResume(actor.userId, parsed.data)
    return jsonResponse(201, { resume }, {}, 'GET, POST, OPTIONS')
  },
)
