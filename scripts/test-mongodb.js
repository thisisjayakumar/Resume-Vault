#!/usr/bin/env node

import { MongoClient } from 'mongodb'
import dotenv from 'dotenv'

dotenv.config()

async function testMongoDB() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI not found in .env file')
    process.exit(1)
  }

  const client = await MongoClient.connect(process.env.MONGODB_URI)
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || 'database')

    const attempts = db.collection('attempts')
    const testKey = `test:${Date.now()}`
    await attempts.insertOne({
      key: testKey,
      attempts: 0,
      locked: false,
      lockExpiry: null,
      lastAttempt: null,
      updatedAt: new Date(),
    })
    const found = await attempts.findOne({ key: testKey })
    if (!found) throw new Error('Attempts write/read failed')
    await attempts.deleteOne({ key: testKey })

    const collections = await db.listCollections().toArray()
    console.log('MongoDB connection OK')
    console.log(`Collections: ${collections.map((c) => c.name).join(', ') || '(none)'}`)
  } catch (error) {
    console.error('MongoDB test failed:', error)
    console.error('Run: npm run setup:mongodb')
    process.exitCode = 1
  } finally {
    await client.close()
  }
}

testMongoDB()
