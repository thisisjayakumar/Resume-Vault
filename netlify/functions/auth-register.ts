import { withApi, parseJsonBody } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { parseOrError, registerSchema } from './_shared/validate'
import { ValidationError } from './_shared/domain/errors'

export const handler = withApi({ methods: ['POST'] }, async ({ event, container }) => {
  const parsed = parseOrError(registerSchema, parseJsonBody(event))
  if (!parsed.ok) throw new ValidationError(parsed.message)
  const result = await container.authService.register(parsed.data)
  return jsonResponse(201, result, {}, 'POST, OPTIONS')
})
