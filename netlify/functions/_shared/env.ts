import { z } from 'zod'

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB_NAME: z.string().optional(),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  ALLOWED_ORIGIN: z.string().optional(),
  ALLOW_SELF_SIGNUP: z.string().optional(),
})

export type Env = z.infer<typeof envSchema>

let cached: Env | null = null

export function getEnv(): Env {
  if (cached) return cached
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment configuration: ${msg}`)
  }
  cached = parsed.data
  return cached
}

export function isSelfSignupEnabled(): boolean {
  return getEnv().ALLOW_SELF_SIGNUP !== 'false'
}
