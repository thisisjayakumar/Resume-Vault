import busboy from 'busboy'
import { withApi, type ApiEvent } from './_shared/http/handler'
import { jsonResponse } from './_shared/http/response'
import { UnauthorizedError, ValidationError } from './_shared/domain/errors'

interface ParsedFile {
  filename: string
  buffer: Buffer
  mimeType: string
}

interface ParsedForm {
  fields: Record<string, string>
  files: Record<string, ParsedFile>
}

function parseMultipartForm(event: ApiEvent): Promise<ParsedForm> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {}
    for (const [key, value] of Object.entries(event.headers)) {
      if (value !== undefined) headers[key.toLowerCase()] = value
    }
    if (!headers['content-type']) {
      reject(new ValidationError('Missing content type'))
      return
    }

    const bb = busboy({ headers })
    const result: ParsedForm = { fields: {}, files: {} }

    bb.on('file', (name: string, file: NodeJS.ReadableStream, info: { filename: string; mimeType: string }) => {
      const chunks: Buffer[] = []
      file.on('data', (data: Buffer) => chunks.push(data))
      file.on('end', () => {
        result.files[name] = {
          filename: info.filename,
          buffer: Buffer.concat(chunks),
          mimeType: info.mimeType,
        }
      })
    })

    bb.on('field', (name: string, value: string) => {
      result.fields[name] = value
    })

    bb.on('finish', () => resolve(result))
    bb.on('error', reject)

    if (event.body) {
      bb.write(event.body, event.isBase64Encoded ? 'base64' : 'binary')
    }
    bb.end()
  })
}

export const handler = withApi(
  { methods: ['POST'], auth: 'required' },
  async ({ event, actor, container }) => {
    if (!actor) throw new UnauthorizedError()

    const form = await parseMultipartForm(event)
    const resumeId = form.fields.resumeId
    const resumeFile = form.files.resume
    if (!resumeId) throw new ValidationError('resumeId is required')
    if (!resumeFile) throw new ValidationError('No file uploaded')

    const version = await container.resumeService.uploadVersion(actor.userId, resumeId, {
      buffer: resumeFile.buffer,
      mimeType: resumeFile.mimeType,
      filename: resumeFile.filename,
    })

    return jsonResponse(201, { version }, {}, 'POST, OPTIONS')
  },
)
