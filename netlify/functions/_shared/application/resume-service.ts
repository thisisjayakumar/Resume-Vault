import crypto from 'crypto'
import type {
  AccessMode,
  PublicResume,
  Resume,
  ResumeDetail,
  ResumeSummary,
  ResumeVersion,
  ResumeVersionDto,
} from '../domain/types'
import { NotFoundError, ValidationError } from '../domain/errors'
import type { BlobStore } from '../ports/blob-store'
import type {
  ResumePatch,
  ResumeRepository,
  UserRepository,
  VersionRepository,
} from '../ports/repositories'
import { hashPassword } from '../security'

const KEEP_VERSIONS = 3
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

function toVersionDto(version: ResumeVersion): ResumeVersionDto {
  return {
    id: version.id,
    resumeId: version.resumeId,
    version: version.version,
    versionLabel: version.versionLabel,
    isLatest: version.isLatest,
    name: version.name,
    mimeType: version.mimeType,
    size: version.size,
    date: version.date,
    createdTime: version.createdTime,
  }
}

function latestOf(resume: Resume, versions: ResumeVersion[]): ResumeVersion | null {
  return (
    versions.find((v) => v.id === resume.activeVersionId) ??
    versions.find((v) => v.isLatest) ??
    versions[0] ??
    null
  )
}

function toSummary(resume: Resume, versions: ResumeVersion[]): ResumeSummary {
  const latest = latestOf(resume, versions)
  return {
    id: resume.id,
    publicId: resume.publicId,
    title: resume.title,
    accessMode: resume.accessMode,
    versionCount: versions.length,
    latestVersion: latest
      ? {
          id: latest.id,
          name: latest.name,
          versionLabel: latest.versionLabel,
          date: latest.date,
          size: latest.size,
        }
      : null,
    updatedAt: resume.updatedAt.toISOString(),
  }
}

function toDetail(resume: Resume, versions: ResumeVersion[]): ResumeDetail {
  return {
    ...toSummary(resume, versions),
    hasAccessPassword: Boolean(resume.accessPasswordHash),
    versions: versions.map(toVersionDto),
  }
}

export class ResumeService {
  constructor(
    private readonly users: UserRepository,
    private readonly resumes: ResumeRepository,
    private readonly versions: VersionRepository,
    private readonly blobs: BlobStore,
  ) {}

  async listResumes(ownerId: string): Promise<ResumeSummary[]> {
    const resumes = await this.resumes.listByOwner(ownerId)
    return Promise.all(
      resumes.map(async (resume) => {
        const versions = await this.versions.listByResume(resume.id)
        return toSummary(resume, versions)
      }),
    )
  }

  async getResume(ownerId: string, resumeId: string): Promise<ResumeDetail> {
    const resume = await this.resumes.findOwned(resumeId, ownerId)
    if (!resume) throw new NotFoundError('Resume not found')
    const versions = await this.versions.listByResume(resume.id)
    return toDetail(resume, versions)
  }

  async createResume(
    ownerId: string,
    input: { title: string; accessMode?: AccessMode; accessPassword?: string },
  ): Promise<ResumeDetail> {
    const title = input.title.trim()
    if (!title) throw new ValidationError('Title is required')
    const accessMode = input.accessMode ?? 'private'
    let accessPasswordHash: string | null = null
    if (accessMode === 'password') {
      if (!input.accessPassword) throw new ValidationError('Access password is required')
      accessPasswordHash = await hashPassword(input.accessPassword)
    }

    const resume = await this.resumes.create({
      ownerId,
      publicId: crypto.randomUUID(),
      title,
      accessMode,
      accessPasswordHash,
    })
    return toDetail(resume, [])
  }

  async updateResume(
    ownerId: string,
    resumeId: string,
    patch: {
      title?: string
      accessMode?: AccessMode
      accessPassword?: string | null
    },
  ): Promise<ResumeDetail> {
    const resume = await this.resumes.findOwned(resumeId, ownerId)
    if (!resume) throw new NotFoundError('Resume not found')

    const update: ResumePatch = {}
    if (patch.title !== undefined) {
      const title = patch.title.trim()
      if (!title) throw new ValidationError('Title is required')
      update.title = title
    }

    const nextMode = patch.accessMode ?? resume.accessMode
    if (patch.accessMode !== undefined) update.accessMode = patch.accessMode

    if (nextMode === 'password') {
      if (patch.accessPassword) {
        update.accessPasswordHash = await hashPassword(patch.accessPassword)
      } else if (!resume.accessPasswordHash) {
        throw new ValidationError('Access password is required for password mode')
      }
    } else {
      update.accessPasswordHash = null
    }

    const updated = await this.resumes.updateOwned(resumeId, ownerId, update)
    if (!updated) throw new NotFoundError('Resume not found')
    const versions = await this.versions.listByResume(updated.id)
    return toDetail(updated, versions)
  }

  async deleteResume(ownerId: string, resumeId: string): Promise<void> {
    const resume = await this.resumes.findOwned(resumeId, ownerId)
    if (!resume) throw new NotFoundError('Resume not found')
    const versions = await this.versions.listByResume(resume.id)
    await this.versions.deleteByResume(resume.id)
    await this.resumes.deleteOwned(resume.id, ownerId)
    for (const version of versions) {
      try {
        await this.blobs.delete(version.fileId)
      } catch (error) {
        console.error('Failed to delete blob for version', version.id, error)
      }
    }
  }

  async uploadVersion(
    ownerId: string,
    resumeId: string,
    file: { buffer: Buffer; mimeType: string; filename: string },
  ): Promise<ResumeVersionDto> {
    const resume = await this.resumes.findOwned(resumeId, ownerId)
    if (!resume) throw new NotFoundError('Resume not found')

    if (file.mimeType !== 'application/pdf') {
      throw new ValidationError('Only PDF files are allowed')
    }
    if (file.buffer.length === 0) {
      throw new ValidationError('File is empty')
    }
    if (file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new ValidationError('File too large')
    }
    if (file.buffer.subarray(0, 4).toString() !== '%PDF') {
      throw new ValidationError('Invalid PDF file')
    }

    const versionNumber = await this.resumes.allocateVersionNumber(resume.id, ownerId)
    if (!versionNumber) throw new NotFoundError('Resume not found')

    const blobKey = `resumes/${ownerId}/${resume.id}/${crypto.randomUUID()}.pdf`
    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex')
    const name = file.filename || `Resume_${versionNumber}.pdf`

    await this.blobs.put(blobKey, file.buffer, 'application/pdf')

    let inserted: ResumeVersion
    try {
      inserted = await this.versions.add({
        resumeId: resume.id,
        ownerId,
        version: versionNumber,
        versionLabel: `v${versionNumber}.0`,
        fileId: blobKey,
        name,
        mimeType: 'application/pdf',
        size: file.buffer.length,
        checksum,
        createdTime: new Date().toISOString(),
      })
      await this.versions.markLatest(resume.id, inserted.id)
      await this.resumes.setActiveVersion(resume.id, ownerId, inserted.id)
    } catch (error) {
      await this.blobs.delete(blobKey).catch(() => undefined)
      throw error
    }

    try {
      const pruned = await this.versions.pruneOldest(resume.id, KEEP_VERSIONS)
      for (const old of pruned) {
        await this.blobs.delete(old.fileId).catch((error) => {
          console.error('Failed to delete pruned blob', old.id, error)
        })
      }
    } catch (error) {
      console.error('Failed to prune old versions', error)
    }

    return toVersionDto(inserted)
  }

  async getPublicResume(publicId: string): Promise<PublicResume> {
    const resume = await this.resumes.findByPublicId(publicId)
    if (!resume || resume.accessMode === 'private') {
      throw new NotFoundError('Resume not found')
    }
    const owner = await this.users.findById(resume.ownerId)
    const latest = await this.versions.findLatest(resume.id)
    return {
      publicId: resume.publicId,
      title: resume.title,
      ownerDisplayName: owner?.displayName || 'Resume owner',
      accessMode: resume.accessMode,
      latestVersion: latest
        ? {
            id: latest.id,
            name: latest.name,
            versionLabel: latest.versionLabel,
            date: latest.date,
            size: latest.size,
          }
        : null,
      updatedAt: resume.updatedAt.toISOString(),
    }
  }
}
