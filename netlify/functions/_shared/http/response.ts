import { corsHeaders } from '../cors'

export interface HttpResponse {
  statusCode: number
  headers: Record<string, string>
  body: string
  isBase64Encoded?: boolean
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
  methods = 'GET, POST, OPTIONS',
): HttpResponse {
  return {
    statusCode,
    headers: {
      ...corsHeaders(methods),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  }
}

export function pdfResponse(
  buffer: Buffer,
  filename: string,
  contentType = 'application/pdf',
  methods = 'POST, OPTIONS',
): HttpResponse {
  const safeFilename = filename.replace(/["\r\n]/g, '_')
  return {
    statusCode: 200,
    headers: {
      ...corsHeaders(methods),
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${safeFilename}"`,
      'Content-Length': String(buffer.length),
    },
    body: buffer.toString('base64'),
    isBase64Encoded: true,
  }
}
