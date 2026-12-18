import { connectLambda } from '@netlify/blobs'
import { DomainError } from '../domain/errors'
import type { AuthActor } from '../domain/types'
import { getClientIP } from '../security'
import { requestId, log } from '../logger'
import { corsHeaders } from '../cors'
import { errorBody } from '../errors'
import type { HttpResponse } from './response'
import { getContainer, type Container } from '../container'

export interface ApiEvent {
  httpMethod: string
  headers: Record<string, string | undefined>
  body: string | null
  queryStringParameters?: Record<string, string | undefined> | null
  isBase64Encoded?: boolean
  blobs?: string
}

export interface HandlerContext {
  event: ApiEvent
  requestId: string
  ip: string
  actor: AuthActor | null
  container: Container
  methods: string[]
}

type HandlerFn = (ctx: HandlerContext) => Promise<HttpResponse> | HttpResponse

type AuthMode = 'none' | 'optional' | 'required'

export function withApi(
  options: { methods: string[]; auth?: AuthMode },
  handler: HandlerFn,
): (event: ApiEvent) => Promise<HttpResponse> {
  const methods = options.methods
  const authMode = options.auth ?? 'none'

  return async (event: ApiEvent): Promise<HttpResponse> => {
    const rid = requestId()
    const headers = corsHeaders(`${methods.join(', ')}, OPTIONS`)

    if (event.httpMethod === 'OPTIONS') {
      return { statusCode: 200, headers, body: '' }
    }
    if (!methods.includes(event.httpMethod)) {
      return {
        statusCode: 405,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(errorBody('Method not allowed', rid)),
      }
    }

    try {
      if (typeof event.blobs === 'string' && event.blobs.length > 0) {
        const headers: Record<string, string> = {}
        for (const [key, value] of Object.entries(event.headers)) {
          if (value !== undefined) headers[key] = value
        }
        try {
          connectLambda({ blobs: event.blobs, headers })
        } catch (error) {
          log('warn', 'connectLambda failed', {
            requestId: rid,
            message: error instanceof Error ? error.message : String(error),
          })
        }
      }

      const container = await getContainer()
      let actor: AuthActor | null = null
      const authorization = event.headers.authorization || event.headers.Authorization
      if (authorization?.startsWith('Bearer ')) {
        const token = authorization.slice('Bearer '.length).trim()
        actor = await container.authService.authenticate(token)
        if (!actor && authMode === 'required') {
          return {
            statusCode: 401,
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify(errorBody('Authentication required', rid)),
          }
        }
      } else if (authMode === 'required') {
        return {
          statusCode: 401,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(errorBody('Authentication required', rid)),
        }
      }

      return await handler({
        event,
        requestId: rid,
        ip: getClientIP(event),
        actor,
        container,
        methods,
      })
    } catch (error) {
      if (error instanceof DomainError) {
        const payload = {
          ...errorBody(error.message, rid),
          ...(error.details ?? {}),
          code: error.code,
        }
        return {
          statusCode: error.statusCode,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      }
      log('error', 'unhandled api error', {
        requestId: rid,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      return {
        statusCode: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(errorBody('Internal server error', rid)),
      }
    }
  }
}

export function parseJsonBody(event: ApiEvent): unknown {
  if (!event.body) return {}
  try {
    return JSON.parse(event.body)
  } catch {
    throw new DomainError('Invalid JSON', 400, 'invalid_json')
  }
}

export function queryParam(event: ApiEvent, name: string): string | undefined {
  return event.queryStringParameters?.[name] ?? undefined
}
