import type { StoredFile } from '../domain/types'
import {
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../domain/errors'
import type { BlobStore, TurnstileVerifier } from '../ports/blob-store'
import type { ResumeRepository, VersionRepository } from '../ports/repositories'
import {
  buildAccessPolicies,
  type AccessPolicy,
} from './access-policy'
import type { RateLimitService } from './rate-limit-service'

export interface DownloadResult extends StoredFile {
  filename: string
}

export class DownloadService {
  private readonly policies: Record<string, AccessPolicy>

  constructor(
    private readonly resumes: ResumeRepository,
    private readonly versions: VersionRepository,
    private readonly blobs: BlobStore,
    private readonly turnstile: TurnstileVerifier,
    private readonly rateLimit: RateLimitService,
  ) {
    this.policies = buildAccessPolicies()
  }

  async downloadOwn(
    ownerId: string,
    resumeId: string,
    versionId?: string,
  ): Promise<DownloadResult> {
    const resume = await this.resumes.findOwned(resumeId, ownerId)
    if (!resume) throw new NotFoundError('Resume not found')

    if (versionId) {
      const version = await this.versions.findByIdForResume(versionId, resume.id)
      if (!version) throw new NotFoundError('Version not found')
      return this.fetch(version.fileId, version.name, version.mimeType)
    }

    if (resume.activeVersionId) {
      const active = await this.versions.findByIdForResume(resume.activeVersionId, resume.id)
      if (active) return this.fetch(active.fileId, active.name, active.mimeType)
    }

    const latest = await this.versions.findLatest(resume.id)
    if (!latest) throw new NotFoundError('No resumes available')
    return this.fetch(latest.fileId, latest.name, latest.mimeType)
  }

  async downloadPublic(
    publicId: string,
    input: { password?: string; turnstileToken?: string; ip: string },
  ): Promise<DownloadResult> {
    const resume = await this.resumes.findByPublicId(publicId)
    if (!resume || resume.accessMode === 'private') {
      throw new NotFoundError('Resume not found')
    }

    const latest = await this.versions.findLatest(resume.id)
    if (!latest) throw new NotFoundError('No resumes available')

    if (resume.accessMode === 'password') {
      const key = `download:${publicId}:${input.ip}`
      await this.rateLimit.assertAllowed(key)

      const turnstileOk = await this.turnstile.verify(input.turnstileToken, input.ip)
      if (!turnstileOk) {
        throw new ValidationError('Captcha verification failed')
      }

      const policy = this.policies[resume.accessMode]
      const allowed = await policy.authorize(resume, { password: input.password })
      if (!allowed) {
        const next = await this.rateLimit.recordFailure(key)
        throw new UnauthorizedError('Incorrect password', {
          remainingAttempts: next.remainingAttempts,
        })
      }
      await this.rateLimit.reset(key)
    }

    return this.fetch(latest.fileId, latest.name, latest.mimeType)
  }

  private async fetch(fileId: string, filename: string, mimeType: string): Promise<DownloadResult> {
    const file = await this.blobs.get(fileId)
    if (!file) throw new NotFoundError('File not found')
    return {
      ...file,
      contentType: file.contentType || mimeType,
      filename,
    }
  }
}
