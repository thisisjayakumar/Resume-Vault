export class DomainError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'DomainError'
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message, 400, 'validation_error')
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication required', details?: Record<string, unknown>) {
    super(message, 401, 'unauthorized', details)
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'forbidden')
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Not found') {
    super(message, 404, 'not_found')
  }
}

export class ConflictError extends DomainError {
  constructor(message: string) {
    super(message, 409, 'conflict')
  }
}

export class TooManyAttemptsError extends DomainError {
  constructor(
    message: string,
    public readonly timeRemaining: number,
  ) {
    super(message, 429, 'too_many_attempts', { timeRemaining, locked: true })
  }
}
