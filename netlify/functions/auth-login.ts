import { withApi, parseJsonBody } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { parseOrError, loginSchema } from './_shared/validate'
import { ValidationError } from './_shared/domain/errors'

export const handler = withApi({ methods: ['POST'] }, async ({ event, ip, container }) => {
  const parsed = parseOrError(loginSchema, parseJsonBody(event))
  if (!parsed.ok) throw new ValidationError(parsed.message)
  const result = await container.authService.login({
    email: parsed.data.email,
    password: parsed.data.password,
    ip,
  })
  return jsonResponse(200, result, {}, 'POST, OPTIONS')
})
