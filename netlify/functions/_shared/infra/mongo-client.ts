import { MongoClient, Db } from 'mongodb'
import { getEnv } from '../env'

let cachedClient: MongoClient | null = null
let cachedDb: Db | null = null

export async function connectToDatabase(): Promise<{ client: MongoClient; db: Db }> {
  if (cachedClient && cachedDb) {
    return { client: cachedClient, db: cachedDb }
  }

  const env = getEnv()
  const client = await MongoClient.connect(env.MONGODB_URI)
  const db = client.db(env.MONGODB_DB_NAME || 'database')

  cachedClient = client
  cachedDb = db

  return { client, db }
}
