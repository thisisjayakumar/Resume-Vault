import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { getEnv } from './env'

const TOKEN_TTL = '12h'
const MAX_ATTEMPTS = 3
const LOCKOUT_DURATION = 24 * 60 * 60 * 1000

export interface SessionTokenPayload {
  sub: string
  role: 'user' | 'admin'
  tv: number
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export async function verifyPasswordHash(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) return false
  try {
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

export function signSessionToken(payload: SessionTokenPayload): string {
  return jwt.sign(payload, getEnv().JWT_SECRET, { expiresIn: TOKEN_TTL })
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getEnv().JWT_SECRET)
    if (typeof decoded === 'string') return null
    if (typeof decoded.sub !== 'string' || typeof decoded.tv !== 'number') return null
    if (decoded.role !== 'user' && decoded.role !== 'admin') return null
    return { sub: decoded.sub, role: decoded.role, tv: decoded.tv }
  } catch {
    return null
  }
}

export function getClientIP(event: { headers: Record<string, string | undefined> }): string {
  return (
    event.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    event.headers['x-nf-client-connection-ip'] ||
    event.headers['x-real-ip'] ||
    'unknown'
  )
}

export interface RateCheck {
  allowed: boolean
  locked: boolean
  timeRemaining: number
  remainingAttempts: number
  shouldLock?: boolean
  lockExpiry?: number | null
}

export function checkRateLimit(
  attemptData: { locked?: boolean; lockExpiry?: number | null; attempts?: number } | null,
): RateCheck {
  const now = Date.now()

  if (attemptData && attemptData.locked) {
    if (attemptData.lockExpiry && now < attemptData.lockExpiry) {
      return {
        allowed: false,
        locked: true,
        timeRemaining: attemptData.lockExpiry - now,
        remainingAttempts: 0,
      }
    }
    return {
      allowed: true,
      locked: false,
      timeRemaining: 0,
      remainingAttempts: MAX_ATTEMPTS,
    }
  }

  const attempts = attemptData?.attempts || 0
  const remainingAttempts = Math.max(0, MAX_ATTEMPTS - attempts)

  if (remainingAttempts <= 0) {
    return {
      allowed: false,
      locked: true,
      timeRemaining: LOCKOUT_DURATION,
      remainingAttempts: 0,
      shouldLock: true,
      lockExpiry: now + LOCKOUT_DURATION,
    }
  }

  return {
    allowed: true,
    locked: false,
    timeRemaining: 0,
    remainingAttempts,
  }
}

export const rateLimitConfig = {
  maxAttempts: MAX_ATTEMPTS,
  lockoutDuration: LOCKOUT_DURATION,
}
