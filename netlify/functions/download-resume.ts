import { withApi, parseJsonBody } from './_shared/http/handler'
import { pdfResponse } from './_shared/http/response'
import { parseOrError, downloadSchema } from './_shared/validate'
import { UnauthorizedError, ValidationError } from './_shared/domain/errors'

export const handler = withApi(
  { methods: ['POST'], auth: 'optional' },
  async ({ event, actor, ip, container }) => {
    const parsed = parseOrError(downloadSchema, parseJsonBody(event))
    if (!parsed.ok) throw new ValidationError(parsed.message)
    const data = parsed.data

    if (data.publicId) {
      const file = await container.downloadService.downloadPublic(data.publicId, {
        password: data.password,
        turnstileToken: data.turnstileToken,
        ip,
      })
      return pdfResponse(file.buffer, file.filename, file.contentType)
    }

    if (!actor) throw new UnauthorizedError()
    if (!data.resumeId) throw new ValidationError('resumeId is required')
    const file = await container.downloadService.downloadOwn(
      actor.userId,
      data.resumeId,
      data.versionId,
    )
    return pdfResponse(file.buffer, file.filename, file.contentType)
  },
)
