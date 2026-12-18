import { z } from 'zod'

export const passwordSchema = z.string().min(1).max(256)
export const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(256),
  displayName: z.string().trim().min(1, 'Display name is required').max(100),
})
export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: passwordSchema,
})
export const resumeCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  accessMode: z.enum(['private', 'password', 'public']).optional(),
  accessPassword: z.string().max(256).optional(),
})
export const resumeUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120).optional(),
  accessMode: z.enum(['private', 'password', 'public']).optional(),
  accessPassword: z.string().max(256).nullable().optional(),
})
export const downloadSchema = z
  .object({
    publicId: z.string().min(1).max(128).optional(),
    resumeId: z.string().min(1).max(128).optional(),
    versionId: z.string().min(1).max(128).optional(),
    password: z.string().max(256).optional(),
    turnstileToken: z.string().max(2048).optional(),
  })
  .refine((data) => Boolean(data.publicId || data.resumeId), {
    message: 'Resume identifier is required',
  })

export function parseOrError<T>(
  schema: z.ZodType<T>,
  data: unknown,
): { ok: true; data: T } | { ok: false; message: string } {
  const r = schema.safeParse(data)
  if (r.success) return { ok: true, data: r.data }
  return { ok: false, message: r.error.issues.map((i) => i.message).join('; ') }
}
