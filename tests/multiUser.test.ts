import { beforeEach, describe, expect, it } from 'vitest'
import crypto from 'crypto'
import { AuthService } from '../netlify/functions/_shared/application/auth-service'
import { DownloadService } from '../netlify/functions/_shared/application/download-service'
import { RateLimitService } from '../netlify/functions/_shared/application/rate-limit-service'
import { ResumeService } from '../netlify/functions/_shared/application/resume-service'
import type {
  AttemptRecord,
  Resume,
  ResumeVersion,
  StoredFile,
  UserRecord,
} from '../netlify/functions/_shared/domain/types'
import { ConflictError, NotFoundError, TooManyAttemptsError, UnauthorizedError } from '../netlify/functions/_shared/domain/errors'
import type {
  AttemptRepository,
  NewResumeInput,
  NewUserInput,
  NewVersionInput,
  ResumePatch,
  ResumeRepository,
  UserRepository,
  VersionRepository,
} from '../netlify/functions/_shared/ports/repositories'
import type { BlobStore, TurnstileVerifier } from '../netlify/functions/_shared/ports/blob-store'

class MemoryUsers implements UserRepository {
  private users = new Map<string, UserRecord>()
  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email) ?? null
  }
  async findById(id: string) {
    return this.users.get(id) ?? null
  }
  async create(input: NewUserInput) {
    const now = new Date()
    const user: UserRecord = {
      id: crypto.randomUUID(),
      ...input,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    }
    this.users.set(user.id, user)
    return user
  }
}

class MemoryResumes implements ResumeRepository {
  resumes = new Map<string, Resume>()
  async listByOwner(ownerId: string) {
    return [...this.resumes.values()].filter((r) => r.ownerId === ownerId)
  }
  async findOwned(resumeId: string, ownerId: string) {
    const r = this.resumes.get(resumeId)
    return r && r.ownerId === ownerId ? r : null
  }
  async findByPublicId(publicId: string) {
    return [...this.resumes.values()].find((r) => r.publicId === publicId) ?? null
  }
  async create(input: NewResumeInput) {
    const now = new Date()
    const resume: Resume = {
      id: crypto.randomUUID(),
      ownerId: input.ownerId,
      publicId: input.publicId,
      title: input.title,
      accessMode: input.accessMode,
      accessPasswordHash: input.accessPasswordHash,
      activeVersionId: null,
      versionSeq: 0,
      createdAt: now,
      updatedAt: now,
    }
    this.resumes.set(resume.id, resume)
    return resume
  }
  async updateOwned(resumeId: string, ownerId: string, patch: ResumePatch) {
    const r = await this.findOwned(resumeId, ownerId)
    if (!r) return null
    const updated = { ...r, ...patch, updatedAt: new Date() }
    this.resumes.set(resumeId, updated)
    return updated
  }
  async deleteOwned(resumeId: string, ownerId: string) {
    const r = await this.findOwned(resumeId, ownerId)
    if (!r) return false
    this.resumes.delete(resumeId)
    return true
  }
  async allocateVersionNumber(resumeId: string, ownerId: string) {
    const r = await this.findOwned(resumeId, ownerId)
    if (!r) return null
    r.versionSeq += 1
    return r.versionSeq
  }
  async setActiveVersion(resumeId: string, ownerId: string, versionId: string | null) {
    const r = await this.findOwned(resumeId, ownerId)
    if (r) r.activeVersionId = versionId
  }
}

class MemoryVersions implements VersionRepository {
  versions = new Map<string, ResumeVersion>()
  async listByResume(resumeId: string) {
    return [...this.versions.values()]
      .filter((v) => v.resumeId === resumeId)
      .sort((a, b) => b.version - a.version)
  }
  async findByIdForResume(versionId: string, resumeId: string) {
    const v = this.versions.get(versionId)
    return v && v.resumeId === resumeId ? v : null
  }
  async findLatest(resumeId: string) {
    const all = await this.listByResume(resumeId)
    return all.find((v) => v.isLatest) ?? all[0] ?? null
  }
  async add(input: NewVersionInput) {
    const now = new Date()
    const v: ResumeVersion = {
      id: crypto.randomUUID(),
      ...input,
      isLatest: false,
      date: now.toISOString(),
      createdAt: now,
    }
    this.versions.set(v.id, v)
    return v
  }
  async markLatest(resumeId: string, versionId: string) {
    for (const v of this.versions.values()) {
      if (v.resumeId === resumeId) v.isLatest = v.id === versionId
    }
  }
  async pruneOldest(resumeId: string, keep: number) {
    const sorted = await this.listByResume(resumeId)
    const old = sorted.slice(keep)
    for (const v of old) this.versions.delete(v.id)
    return old
  }
  async deleteByResume(resumeId: string) {
    for (const [id, v] of this.versions) {
      if (v.resumeId === resumeId) this.versions.delete(id)
    }
  }
}

class MemoryAttempts implements AttemptRepository {
  attempts = new Map<string, AttemptRecord>()
  async get(key: string) {
    return this.attempts.get(key) ?? null
  }
  async upsert(key: string, patch: Partial<AttemptRecord>) {
    const current = this.attempts.get(key) ?? {
      key,
      attempts: 0,
      locked: false,
      lockExpiry: null,
      lastAttempt: null,
      updatedAt: new Date(),
    }
    const next = { ...current, ...patch, key, updatedAt: new Date() }
    this.attempts.set(key, next)
    return next
  }
  async reset(key: string) {
    this.attempts.delete(key)
  }
}

class MemoryBlobs implements BlobStore {
  files = new Map<string, Buffer>()
  async put(key: string, data: Buffer) {
    this.files.set(key, Buffer.from(data))
  }
  async get(key: string): Promise<StoredFile | null> {
    const buffer = this.files.get(key)
    return buffer ? { buffer, contentType: 'application/pdf', name: key } : null
  }
  async delete(key: string) {
    this.files.delete(key)
  }
}

const allowAllTurnstile: TurnstileVerifier = {
  async verify() {
    return true
  },
}

function pdf(tag: string): Buffer {
  return Buffer.from(`%PDF-1.4 ${tag}`)
}

function setup() {
  const users = new MemoryUsers()
  const resumes = new MemoryResumes()
  const versions = new MemoryVersions()
  const attempts = new MemoryAttempts()
  const blobs = new MemoryBlobs()
  const rateLimit = new RateLimitService(attempts)
  return {
    users,
    resumes,
    versions,
    attempts,
    blobs,
    rateLimit,
    resumeService: new ResumeService(users, resumes, versions, blobs),
    downloadService: new DownloadService(resumes, versions, blobs, allowAllTurnstile, rateLimit),
    authService: new AuthService(users, rateLimit),
  }
}

beforeEach(() => {
  process.env.MONGODB_URI = 'mongodb://localhost:27017/test'
  process.env.JWT_SECRET = 'test-secret-key'
  process.env.ALLOW_SELF_SIGNUP = 'true'
})

describe('ResumeService ownership and versions', () => {
  it('isolates resumes by owner and keeps the latest three versions', async () => {
    const { users, resumeService, versions, blobs } = setup()
    const owner = await users.create({
      email: 'owner@example.com',
      displayName: 'Owner',
      passwordHash: 'x',
      role: 'user',
    })
    const other = await users.create({
      email: 'other@example.com',
      displayName: 'Other',
      passwordHash: 'x',
      role: 'user',
    })

    const created = await resumeService.createResume(owner.id, {
      title: 'Backend',
      accessMode: 'private',
    })

    await expect(resumeService.getResume(other.id, created.id)).rejects.toBeInstanceOf(NotFoundError)

    for (let i = 1; i <= 4; i += 1) {
      await resumeService.uploadVersion(owner.id, created.id, {
        buffer: pdf(String(i)),
        mimeType: 'application/pdf',
        filename: `Resume_v${i}.pdf`,
      })
    }

    const detail = await resumeService.getResume(owner.id, created.id)
    expect(detail.versions).toHaveLength(3)
    expect(detail.versions.map((v) => v.version)).toEqual([4, 3, 2])
    expect(detail.latestVersion?.versionLabel).toBe('v4.0')
    expect(await versions.listByResume(created.id)).toHaveLength(3)
    expect(blobs.files.size).toBe(3)
  })
})

describe('DownloadService access policy', () => {
  it('requires the per-resume password and rate-limits failures', async () => {
    const { users, resumeService, downloadService } = setup()
    const owner = await users.create({
      email: 'owner@example.com',
      displayName: 'Owner',
      passwordHash: 'x',
      role: 'user',
    })
    const resume = await resumeService.createResume(owner.id, {
      title: 'Backend',
      accessMode: 'password',
      accessPassword: 'correct-horse',
    })
    await resumeService.uploadVersion(owner.id, resume.id, {
      buffer: pdf('secret'),
      mimeType: 'application/pdf',
      filename: 'Backend.pdf',
    })

    for (let i = 0; i < 3; i += 1) {
      await expect(
        downloadService.downloadPublic(resume.publicId, {
          password: 'wrong',
          ip: '1.2.3.4',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedError)
    }

    await expect(
      downloadService.downloadPublic(resume.publicId, {
        password: 'correct-horse',
        ip: '1.2.3.4',
      }),
    ).rejects.toBeInstanceOf(TooManyAttemptsError)

    const file = await downloadService.downloadPublic(resume.publicId, {
      password: 'correct-horse',
      ip: '5.6.7.8',
    })
    expect(file.buffer.toString()).toBe('%PDF-1.4 secret')
  })

  it('hides private resumes and allows public resumes without credentials', async () => {
    const { users, resumeService, downloadService } = setup()
    const owner = await users.create({
      email: 'owner@example.com',
      displayName: 'Owner',
      passwordHash: 'x',
      role: 'user',
    })
    const privateResume = await resumeService.createResume(owner.id, {
      title: 'Private',
      accessMode: 'private',
    })
    const publicResume = await resumeService.createResume(owner.id, {
      title: 'Public',
      accessMode: 'public',
    })
    await resumeService.uploadVersion(owner.id, publicResume.id, {
      buffer: pdf('public'),
      mimeType: 'application/pdf',
      filename: 'Public.pdf',
    })

    await expect(
      downloadService.downloadPublic(privateResume.publicId, { ip: '1.2.3.4' }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      resumeService.getPublicResume(privateResume.publicId),
    ).rejects.toBeInstanceOf(NotFoundError)

    const file = await downloadService.downloadPublic(publicResume.publicId, { ip: '1.2.3.4' })
    expect(file.filename).toBe('Public.pdf')
  })
})

describe('AuthService', () => {
  it('registers, logs in, and rejects duplicates', async () => {
    const { authService } = setup()
    const result = await authService.register({
      email: '  User@Example.com ',
      password: 'password123',
      displayName: 'User',
    })
    expect(result.user.email).toBe('user@example.com')
    expect(result.token).toBeTruthy()

    const actor = await authService.authenticate(result.token)
    expect(actor?.userId).toBe(result.user.id)

    await expect(
      authService.register({
        email: 'user@example.com',
        password: 'password123',
        displayName: 'Again',
      }),
    ).rejects.toBeInstanceOf(ConflictError)

    await expect(
      authService.login({
        email: 'user@example.com',
        password: 'wrong',
        ip: '1.2.3.4',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError)

    const loggedIn = await authService.login({
      email: 'user@example.com',
      password: 'password123',
      ip: '1.2.3.4',
    })
    expect(loggedIn.user.id).toBe(result.user.id)
  })
})
