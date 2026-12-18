import crypto from 'crypto'
import type { User, UserRecord } from '../domain/types'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyAttemptsError,
  UnauthorizedError,
} from '../domain/errors'
import type { UserRepository } from '../ports/repositories'
import { isSelfSignupEnabled } from '../env'
import {
  hashPassword,
  signSessionToken,
  verifyPasswordHash,
  verifySessionToken,
} from '../security'
import type { RateLimitService } from './rate-limit-service'

export interface AuthResult {
  token: string
  user: User
}

function toPublicUser(user: UserRecord): User {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  }
}

function issueToken(user: UserRecord): string {
  return signSessionToken({
    sub: user.id,
    role: user.role,
    tv: user.tokenVersion,
  })
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly rateLimit: RateLimitService,
  ) {}

  async register(input: { email: string; password: string; displayName: string }): Promise<AuthResult> {
    if (!isSelfSignupEnabled()) {
      throw new ForbiddenError('Registration is disabled')
    }
    const email = input.email.trim().toLowerCase()
    const displayName = input.displayName.trim()
    const existing = await this.users.findByEmail(email)
    if (existing) {
      throw new ConflictError('An account with this email already exists')
    }
    const passwordHash = await hashPassword(input.password)
    const user = await this.users.create({
      email,
      displayName,
      passwordHash,
      role: 'user',
    })
    return { token: issueToken(user), user: toPublicUser(user) }
  }

  async login(input: { email: string; password: string; ip: string }): Promise<AuthResult> {
    const key = `login:${input.ip}`
    const status = await this.rateLimit.check(key)
    if (!status.allowed) {
      throw new TooManyAttemptsError(
        'Too many failed attempts. Please try again later.',
        status.timeRemaining,
      )
    }

    const email = input.email.trim().toLowerCase()
    const user = await this.users.findByEmail(email)
    const valid = user ? await verifyPasswordHash(input.password, user.passwordHash) : false
    if (!user || !valid) {
      const next = await this.rateLimit.recordFailure(key)
      throw new UnauthorizedError('Invalid email or password', {
        remainingAttempts: next.remainingAttempts,
      })
    }

    await this.rateLimit.reset(key)
    return { token: issueToken(user), user: toPublicUser(user) }
  }

  async authenticate(token: string): Promise<{ userId: string; role: 'user' | 'admin' } | null> {
    const payload = verifySessionToken(token)
    if (!payload) return null
    const user = await this.users.findById(payload.sub)
    if (!user || user.tokenVersion !== payload.tv) return null
    return { userId: user.id, role: user.role }
  }

  async getMe(userId: string): Promise<User> {
    const user = await this.users.findById(userId)
    if (!user) throw new NotFoundError('User not found')
    return toPublicUser(user)
  }

  newPublicId(): string {
    return crypto.randomUUID()
  }
}
