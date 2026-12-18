import type { AttemptRepository } from '../ports/repositories'
import { checkRateLimit, rateLimitConfig, type RateCheck } from '../security'
import { TooManyAttemptsError } from '../domain/errors'

export class RateLimitService {
  constructor(private readonly attempts: AttemptRepository) {}

  private static toAttemptData(attempt: Awaited<ReturnType<AttemptRepository['get']>>) {
    if (!attempt) return null
    return {
      attempts: attempt.attempts,
      locked: attempt.locked,
      lockExpiry: attempt.lockExpiry ? attempt.lockExpiry.getTime() : null,
    }
  }

  async check(key: string): Promise<RateCheck> {
    const attempt = await this.attempts.get(key)
    const result = checkRateLimit(RateLimitService.toAttemptData(attempt))

    if (result.shouldLock) {
      await this.attempts.upsert(key, {
        attempts: rateLimitConfig.maxAttempts,
        locked: true,
        lockExpiry: new Date(result.lockExpiry ?? Date.now() + rateLimitConfig.lockoutDuration),
        lastAttempt: new Date(),
      })
    } else if (attempt?.locked && !result.locked) {
      await this.attempts.reset(key)
    }

    return result
  }

  async assertAllowed(key: string): Promise<RateCheck> {
    const result = await this.check(key)
    if (!result.allowed) {
      throw new TooManyAttemptsError(
        'Too many failed attempts. Please try again later.',
        result.timeRemaining,
      )
    }
    return result
  }

  async recordFailure(key: string): Promise<RateCheck> {
    const current = await this.attempts.get(key)
    const attempts = (current?.attempts ?? 0) + 1

    if (attempts >= rateLimitConfig.maxAttempts) {
      await this.attempts.upsert(key, {
        attempts,
        locked: true,
        lockExpiry: new Date(Date.now() + rateLimitConfig.lockoutDuration),
        lastAttempt: new Date(),
      })
    } else {
      await this.attempts.upsert(key, {
        attempts,
        locked: false,
        lockExpiry: null,
        lastAttempt: new Date(),
      })
    }

    return this.check(key)
  }

  async reset(key: string): Promise<void> {
    await this.attempts.reset(key)
  }
}
