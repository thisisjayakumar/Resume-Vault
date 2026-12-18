#!/usr/bin/env node

import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import { MongoClient, ObjectId } from 'mongodb'

dotenv.config()

async function migrate() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI not found in environment variables')
    process.exit(1)
  }

  const client = await MongoClient.connect(process.env.MONGODB_URI)
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || 'database')
    const users = db.collection('users')
    const resumes = db.collection('resumes')
    const versions = db.collection('versions')
    const attempts = db.collection('attempts')

    await users.createIndex({ email: 1 }, { unique: true, name: 'email_unique' })
    await resumes.createIndex({ ownerId: 1, updatedAt: -1 }, { name: 'owner_recent' })
    await resumes.createIndex({ publicId: 1 }, { unique: true, name: 'publicId_unique' })
    await versions.createIndex({ resumeId: 1, version: -1 }, { name: 'resume_version' })
    await versions.createIndex({ resumeId: 1, isLatest: 1 }, { name: 'resume_latest' })
    await attempts.createIndex({ key: 1 }, { unique: true, name: 'key_unique' })
    await attempts.createIndex(
      { lockExpiry: 1 },
      {
        expireAfterSeconds: 3600,
        name: 'lockExpiry_ttl',
        partialFilterExpression: { lockExpiry: { $type: 'date' } },
      },
    )

    const legacyVersions = await versions.find({ documentId: 'resume' }).toArray()
    const legacyMetadata = await db.collection('metadata').findOne({ key: 'versions' })

    if (legacyVersions.length === 0 && !legacyMetadata) {
      console.log('No legacy single-resume data found; indexes created.')
      return
    }

    const bootstrapEmail = (process.env.BOOTSTRAP_EMAIL || '').trim().toLowerCase()
    if (!bootstrapEmail) {
      console.error('BOOTSTRAP_EMAIL is required to migrate legacy resume data')
      process.exit(1)
    }

    let user = await users.findOne({ email: bootstrapEmail })
    if (!user) {
      let passwordHash = process.env.BOOTSTRAP_PASSWORD_HASH
      if (!passwordHash && process.env.BOOTSTRAP_PASSWORD) {
        passwordHash = await bcrypt.hash(process.env.BOOTSTRAP_PASSWORD, 10)
      }
      if (!passwordHash) {
        console.error('Set BOOTSTRAP_PASSWORD_HASH or BOOTSTRAP_PASSWORD')
        process.exit(1)
      }
      const now = new Date()
      const inserted = await users.insertOne({
        email: bootstrapEmail,
        displayName: process.env.BOOTSTRAP_DISPLAY_NAME || 'Resume Owner',
        passwordHash,
        role: 'admin',
        tokenVersion: 1,
        createdAt: now,
        updatedAt: now,
      })
      user = await users.findOne({ _id: inserted.insertedId })
      console.log(`Created bootstrap user ${bootstrapEmail}`)
    }

    const ownerId = user._id
    let resume = await resumes.findOne({ ownerId })
    if (!resume) {
      const now = new Date()
      const publicId = process.env.LEGACY_RESUME_PUBLIC_ID || crypto.randomUUID()
      const legacyHash = (process.env.PASSWORD_HASH || '').trim() || null
      const inserted = await resumes.insertOne({
        ownerId,
        publicId,
        title: 'Resume',
        accessMode: legacyHash ? 'password' : 'private',
        accessPasswordHash: legacyHash,
        activeVersionId: null,
        versionSeq: 0,
        createdAt: now,
        updatedAt: now,
      })
      resume = await resumes.findOne({ _id: inserted.insertedId })
      console.log(`Created legacy resume with publicId: ${publicId}`)
    }

    let migratedCount = 0
    for (const doc of legacyVersions) {
      await versions.updateOne(
        { _id: doc._id },
        {
          $set: {
            resumeId: resume._id,
            ownerId,
          },
          $unset: { documentId: '' },
        },
      )
      migratedCount += 1
    }

    const legacyMetaValues = Array.isArray(legacyMetadata?.value) ? legacyMetadata.value : []
    if (legacyVersions.length === 0 && legacyMetaValues.length > 0) {
      for (let i = 0; i < legacyMetaValues.length; i += 1) {
        const v = legacyMetaValues[i]
        const version = legacyMetaValues.length - i
        await versions.insertOne({
          resumeId: resume._id,
          ownerId,
          version,
          versionLabel: `v${version}.0`,
          isLatest: i === 0,
          fileId: v.id,
          name: v.name,
          mimeType: 'application/pdf',
          size: 0,
          checksum: '',
          date: v.date || new Date().toISOString(),
          createdTime: v.createdTime || new Date().toISOString(),
          createdAt: new Date(v.date || v.createdTime || Date.now()),
        })
        migratedCount += 1
      }
    }

    const allVersions = await versions
      .find({ resumeId: resume._id })
      .sort({ version: -1 })
      .toArray()
    const latest = allVersions.find((v) => v.isLatest) || allVersions[0]
    const maxVersion = allVersions.reduce((max, v) => Math.max(max, Number(v.version) || 0), 0)

    await resumes.updateOne(
      { _id: resume._id },
      {
        $set: {
          activeVersionId: latest ? latest._id.toHexString() : null,
          versionSeq: Math.max(Number(resume.versionSeq) || 0, maxVersion),
          updatedAt: new Date(),
        },
      },
    )

    console.log(`Migrated ${migratedCount} legacy versions to resume ${resume._id.toHexString()}`)
  } finally {
    await client.close()
  }
}

migrate().catch((error) => {
  console.error('Migration failed:', error)
  process.exit(1)
})
