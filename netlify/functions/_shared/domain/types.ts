export type AccessMode = 'private' | 'password' | 'public'
export type UserRole = 'user' | 'admin'

export interface UserRecord {
  id: string
  email: string
  displayName: string
  passwordHash: string
  role: UserRole
  tokenVersion: number
  createdAt: Date
  updatedAt: Date
}

export interface User {
  id: string
  email: string
  displayName: string
  role: UserRole
  createdAt: Date
}

export interface Resume {
  id: string
  ownerId: string
  publicId: string
  title: string
  accessMode: AccessMode
  accessPasswordHash: string | null
  activeVersionId: string | null
  versionSeq: number
  createdAt: Date
  updatedAt: Date
}

export interface ResumeVersion {
  id: string
  resumeId: string
  ownerId: string
  version: number
  versionLabel: string
  isLatest: boolean
  fileId: string
  name: string
  mimeType: string
  size: number
  checksum: string
  date: string
  createdTime: string
  createdAt: Date
}

export interface AuthActor {
  userId: string
  role: UserRole
}

export interface ResumeSummary {
  id: string
  publicId: string
  title: string
  accessMode: AccessMode
  versionCount: number
  latestVersion: {
    id: string
    name: string
    versionLabel: string
    date: string
    size: number
  } | null
  updatedAt: string
}

export interface ResumeDetail extends ResumeSummary {
  hasAccessPassword: boolean
  versions: ResumeVersionDto[]
}

export interface ResumeVersionDto {
  id: string
  resumeId: string
  version: number
  versionLabel: string
  isLatest: boolean
  name: string
  mimeType: string
  size: number
  date: string
  createdTime: string
}

export interface PublicResume {
  publicId: string
  title: string
  ownerDisplayName: string
  accessMode: Exclude<AccessMode, 'private'>
  latestVersion: {
    id: string
    name: string
    versionLabel: string
    date: string
    size: number
  } | null
  updatedAt: string
}

export interface AttemptRecord {
  key: string
  attempts: number
  locked: boolean
  lockExpiry: Date | null
  lastAttempt: Date | null
  updatedAt: Date
}

export interface StoredFile {
  buffer: Buffer
  contentType: string
  name: string
}
