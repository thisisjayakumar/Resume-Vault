import { Collection, Db, ObjectId } from 'mongodb'
import type {
  AccessMode,
  AttemptRecord,
  Resume,
  ResumeVersion,
  UserRecord,
} from '../domain/types'
import type {
  AttemptRepository,
  NewResumeInput,
  NewUserInput,
  NewVersionInput,
  ResumePatch,
  ResumeRepository,
  UserRepository,
  VersionRepository,
} from '../ports/repositories'

function objectId(id: string | undefined): ObjectId | null {
  if (!id || !ObjectId.isValid(id)) return null
  return new ObjectId(id)
}

function idString(value: unknown): string {
  return value instanceof ObjectId ? value.toHexString() : String(value)
}

interface UserDoc {
  _id: ObjectId
  email: string
  displayName: string
  passwordHash: string
  role: 'user' | 'admin'
  tokenVersion: number
  createdAt: Date
  updatedAt: Date
}

interface ResumeDoc {
  _id: ObjectId
  ownerId: ObjectId
  publicId: string
  title: string
  accessMode: AccessMode
  accessPasswordHash: string | null
  activeVersionId: string | null
  versionSeq: number
  createdAt: Date
  updatedAt: Date
}

interface VersionDoc {
  _id: ObjectId
  resumeId: ObjectId
  ownerId: ObjectId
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

interface AttemptDoc {
  key: string
  attempts: number
  locked: boolean
  lockExpiry: Date | null
  lastAttempt: Date | null
  updatedAt: Date
}

function toUser(doc: UserDoc): UserRecord {
  return {
    id: doc._id.toHexString(),
    email: doc.email,
    displayName: doc.displayName,
    passwordHash: doc.passwordHash,
    role: doc.role,
    tokenVersion: doc.tokenVersion,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function toResume(doc: ResumeDoc): Resume {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId.toHexString(),
    publicId: doc.publicId,
    title: doc.title,
    accessMode: doc.accessMode,
    accessPasswordHash: doc.accessPasswordHash,
    activeVersionId: doc.activeVersionId,
    versionSeq: doc.versionSeq,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function toVersion(doc: VersionDoc): ResumeVersion {
  return {
    id: doc._id.toHexString(),
    resumeId: doc.resumeId.toHexString(),
    ownerId: doc.ownerId.toHexString(),
    version: doc.version,
    versionLabel: doc.versionLabel,
    isLatest: doc.isLatest,
    fileId: doc.fileId,
    name: doc.name,
    mimeType: doc.mimeType,
    size: doc.size,
    checksum: doc.checksum,
    date: doc.date,
    createdTime: doc.createdTime,
    createdAt: doc.createdAt,
  }
}

function toAttempt(doc: AttemptDoc): AttemptRecord {
  return {
    key: doc.key,
    attempts: doc.attempts,
    locked: doc.locked,
    lockExpiry: doc.lockExpiry,
    lastAttempt: doc.lastAttempt,
    updatedAt: doc.updatedAt,
  }
}

export class MongoUserRepository implements UserRepository {
  constructor(private readonly users: Collection<UserDoc>) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const doc = await this.users.findOne({ email })
    return doc ? toUser(doc) : null
  }

  async findById(id: string): Promise<UserRecord | null> {
    const _id = objectId(id)
    if (!_id) return null
    const doc = await this.users.findOne({ _id })
    return doc ? toUser(doc) : null
  }

  async create(input: NewUserInput): Promise<UserRecord> {
    const now = new Date()
    const doc: Omit<UserDoc, '_id'> = {
      email: input.email,
      displayName: input.displayName,
      passwordHash: input.passwordHash,
      role: input.role,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    }
    const result = await this.users.insertOne(doc as UserDoc)
    return toUser({ ...doc, _id: result.insertedId })
  }
}

export class MongoResumeRepository implements ResumeRepository {
  constructor(private readonly resumes: Collection<ResumeDoc>) {}

  async listByOwner(ownerId: string): Promise<Resume[]> {
    const owner = objectId(ownerId)
    if (!owner) return []
    const docs = await this.resumes.find({ ownerId: owner }).sort({ updatedAt: -1 }).toArray()
    return docs.map(toResume)
  }

  async findOwned(resumeId: string, ownerId: string): Promise<Resume | null> {
    const _id = objectId(resumeId)
    const owner = objectId(ownerId)
    if (!_id || !owner) return null
    const doc = await this.resumes.findOne({ _id, ownerId: owner })
    return doc ? toResume(doc) : null
  }

  async findByPublicId(publicId: string): Promise<Resume | null> {
    const doc = await this.resumes.findOne({ publicId })
    return doc ? toResume(doc) : null
  }

  async create(input: NewResumeInput): Promise<Resume> {
    const owner = objectId(input.ownerId)
    if (!owner) throw new Error('Invalid owner id')
    const now = new Date()
    const doc: Omit<ResumeDoc, '_id'> = {
      ownerId: owner,
      publicId: input.publicId,
      title: input.title,
      accessMode: input.accessMode,
      accessPasswordHash: input.accessPasswordHash,
      activeVersionId: null,
      versionSeq: 0,
      createdAt: now,
      updatedAt: now,
    }
    const result = await this.resumes.insertOne(doc as ResumeDoc)
    return toResume({ ...doc, _id: result.insertedId })
  }

  async updateOwned(resumeId: string, ownerId: string, patch: ResumePatch): Promise<Resume | null> {
    const _id = objectId(resumeId)
    const owner = objectId(ownerId)
    if (!_id || !owner) return null

    const set: Record<string, unknown> = { updatedAt: new Date() }
    if (patch.title !== undefined) set.title = patch.title
    if (patch.accessMode !== undefined) set.accessMode = patch.accessMode
    if (patch.accessPasswordHash !== undefined) set.accessPasswordHash = patch.accessPasswordHash

    const result = await this.resumes.findOneAndUpdate(
      { _id, ownerId: owner },
      { $set: set },
      { returnDocument: 'after' },
    )
    return result ? toResume(result) : null
  }

  async deleteOwned(resumeId: string, ownerId: string): Promise<boolean> {
    const _id = objectId(resumeId)
    const owner = objectId(ownerId)
    if (!_id || !owner) return false
    const result = await this.resumes.deleteOne({ _id, ownerId: owner })
    return result.deletedCount === 1
  }

  async allocateVersionNumber(resumeId: string, ownerId: string): Promise<number | null> {
    const _id = objectId(resumeId)
    const owner = objectId(ownerId)
    if (!_id || !owner) return null
    const doc = await this.resumes.findOneAndUpdate(
      { _id, ownerId: owner },
      { $inc: { versionSeq: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: 'after' },
    )
    return doc ? doc.versionSeq : null
  }

  async setActiveVersion(resumeId: string, ownerId: string, versionId: string | null): Promise<void> {
    const _id = objectId(resumeId)
    const owner = objectId(ownerId)
    if (!_id || !owner) return
    await this.resumes.updateOne(
      { _id, ownerId: owner },
      { $set: { activeVersionId: versionId, updatedAt: new Date() } },
    )
  }
}

export class MongoVersionRepository implements VersionRepository {
  constructor(private readonly versions: Collection<VersionDoc>) {}

  async listByResume(resumeId: string): Promise<ResumeVersion[]> {
    const resume = objectId(resumeId)
    if (!resume) return []
    const docs = await this.versions.find({ resumeId: resume }).sort({ version: -1 }).toArray()
    return docs.map(toVersion)
  }

  async findByIdForResume(versionId: string, resumeId: string): Promise<ResumeVersion | null> {
    const _id = objectId(versionId)
    const resume = objectId(resumeId)
    if (!_id || !resume) return null
    const doc = await this.versions.findOne({ _id, resumeId: resume })
    return doc ? toVersion(doc) : null
  }

  async findLatest(resumeId: string): Promise<ResumeVersion | null> {
    const resume = objectId(resumeId)
    if (!resume) return null
    const doc =
      (await this.versions.findOne({ resumeId: resume, isLatest: true })) ??
      (await this.versions.findOne({ resumeId: resume }, { sort: { version: -1 } }))
    return doc ? toVersion(doc) : null
  }

  async add(input: NewVersionInput): Promise<ResumeVersion> {
    const resume = objectId(input.resumeId)
    const owner = objectId(input.ownerId)
    if (!resume || !owner) throw new Error('Invalid resume or owner id')
    const now = new Date()
    const doc: Omit<VersionDoc, '_id'> = {
      resumeId: resume,
      ownerId: owner,
      version: input.version,
      versionLabel: input.versionLabel,
      isLatest: false,
      fileId: input.fileId,
      name: input.name,
      mimeType: input.mimeType,
      size: input.size,
      checksum: input.checksum,
      date: now.toISOString(),
      createdTime: input.createdTime,
      createdAt: now,
    }
    const result = await this.versions.insertOne(doc as VersionDoc)
    return toVersion({ ...doc, _id: result.insertedId })
  }

  async markLatest(resumeId: string, versionId: string): Promise<void> {
    const resume = objectId(resumeId)
    const _id = objectId(versionId)
    if (!resume || !_id) return
    await this.versions.updateMany(
      { resumeId: resume, isLatest: true },
      { $set: { isLatest: false } },
    )
    await this.versions.updateOne({ _id, resumeId: resume }, { $set: { isLatest: true } })
  }

  async pruneOldest(resumeId: string, keep: number): Promise<ResumeVersion[]> {
    const resume = objectId(resumeId)
    if (!resume) return []
    const docs = await this.versions
      .find({ resumeId: resume })
      .sort({ version: -1 })
      .skip(keep)
      .toArray()
    if (docs.length === 0) return []
    await this.versions.deleteMany({ _id: { $in: docs.map((d) => d._id) } })
    return docs.map(toVersion)
  }

  async deleteByResume(resumeId: string): Promise<void> {
    const resume = objectId(resumeId)
    if (!resume) return
    await this.versions.deleteMany({ resumeId: resume })
  }
}

export class MongoAttemptRepository implements AttemptRepository {
  constructor(private readonly attempts: Collection<AttemptDoc>) {}

  async get(key: string): Promise<AttemptRecord | null> {
    const doc = await this.attempts.findOne({ key })
    return doc ? toAttempt(doc) : null
  }

  async upsert(key: string, patch: Partial<AttemptRecord>): Promise<AttemptRecord> {
    const set: Record<string, unknown> = { key, updatedAt: new Date() }
    if (patch.attempts !== undefined) set.attempts = patch.attempts
    if (patch.locked !== undefined) set.locked = patch.locked
    if (patch.lockExpiry !== undefined) set.lockExpiry = patch.lockExpiry
    if (patch.lastAttempt !== undefined) set.lastAttempt = patch.lastAttempt

    const doc = await this.attempts.findOneAndUpdate(
      { key },
      { $set: set },
      { upsert: true, returnDocument: 'after' },
    )
    if (!doc) throw new Error('Failed to update attempts')
    return toAttempt(doc)
  }

  async reset(key: string): Promise<void> {
    await this.attempts.deleteOne({ key })
  }
}

export function repositories(db: Db) {
  return {
    users: new MongoUserRepository(db.collection<UserDoc>('users')),
    resumes: new MongoResumeRepository(db.collection<ResumeDoc>('resumes')),
    versions: new MongoVersionRepository(db.collection<VersionDoc>('versions')),
    attempts: new MongoAttemptRepository(db.collection<AttemptDoc>('attempts')),
  }
}
