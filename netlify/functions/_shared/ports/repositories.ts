import type {
  AccessMode,
  AttemptRecord,
  Resume,
  ResumeVersion,
  UserRecord,
} from '../domain/types'

export interface NewUserInput {
  email: string
  displayName: string
  passwordHash: string
  role: 'user' | 'admin'
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>
  findById(id: string): Promise<UserRecord | null>
  create(input: NewUserInput): Promise<UserRecord>
}

export interface NewResumeInput {
  ownerId: string
  publicId: string
  title: string
  accessMode: AccessMode
  accessPasswordHash: string | null
}

export interface ResumePatch {
  title?: string
  accessMode?: AccessMode
  accessPasswordHash?: string | null
}

export interface ResumeRepository {
  listByOwner(ownerId: string): Promise<Resume[]>
  findOwned(resumeId: string, ownerId: string): Promise<Resume | null>
  findByPublicId(publicId: string): Promise<Resume | null>
  create(input: NewResumeInput): Promise<Resume>
  updateOwned(resumeId: string, ownerId: string, patch: ResumePatch): Promise<Resume | null>
  deleteOwned(resumeId: string, ownerId: string): Promise<boolean>
  allocateVersionNumber(resumeId: string, ownerId: string): Promise<number | null>
  setActiveVersion(resumeId: string, ownerId: string, versionId: string | null): Promise<void>
}

export interface NewVersionInput {
  resumeId: string
  ownerId: string
  version: number
  versionLabel: string
  fileId: string
  name: string
  mimeType: string
  size: number
  checksum: string
  createdTime: string
}

export interface VersionRepository {
  listByResume(resumeId: string): Promise<ResumeVersion[]>
  findByIdForResume(versionId: string, resumeId: string): Promise<ResumeVersion | null>
  findLatest(resumeId: string): Promise<ResumeVersion | null>
  add(input: NewVersionInput): Promise<ResumeVersion>
  markLatest(resumeId: string, versionId: string): Promise<void>
  pruneOldest(resumeId: string, keep: number): Promise<ResumeVersion[]>
  deleteByResume(resumeId: string): Promise<void>
}

export interface AttemptRepository {
  get(key: string): Promise<AttemptRecord | null>
  upsert(key: string, patch: Partial<AttemptRecord>): Promise<AttemptRecord>
  reset(key: string): Promise<void>
}
