#!/usr/bin/env node

import { MongoClient } from 'mongodb'
import dotenv from 'dotenv'

dotenv.config()

async function setupMongoDB() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI not found in environment variables')
    process.exit(1)
  }

  const client = await MongoClient.connect(process.env.MONGODB_URI)
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || 'database')

    await db.collection('users').createIndex({ email: 1 }, { unique: true, name: 'email_unique' })
    await db.collection('resumes').createIndex({ ownerId: 1, updatedAt: -1 }, { name: 'owner_recent' })
    await db.collection('resumes').createIndex({ publicId: 1 }, { unique: true, name: 'publicId_unique' })
    await db.collection('versions').createIndex({ resumeId: 1, version: -1 }, { name: 'resume_version' })
    await db.collection('versions').createIndex({ resumeId: 1, isLatest: 1 }, { name: 'resume_latest' })
    await db.collection('attempts').createIndex({ key: 1 }, { unique: true, name: 'key_unique' })
    await db.collection('attempts').createIndex(
      { lockExpiry: 1 },
      {
        expireAfterSeconds: 3600,
        name: 'lockExpiry_ttl',
        partialFilterExpression: { lockExpiry: { $type: 'date' } },
      },
    )

    console.log('MongoDB collections and indexes configured')
  } finally {
    await client.close()
  }
}

setupMongoDB().catch((error) => {
  console.error('MongoDB setup failed:', error)
  process.exit(1)
})
