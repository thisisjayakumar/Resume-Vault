import { getStore } from '@netlify/blobs'
import type { StoredFile } from '../domain/types'
import type { BlobStore } from '../ports/blob-store'

const STORE_NAME = 'resumes'

function store() {
  try {
    return getStore(STORE_NAME)
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'MissingBlobsEnvironmentError') {
      throw error
    }
    const siteID = process.env.NETLIFY_SITE_ID || process.env.SITE_ID
    const token = process.env.NETLIFY_BLOBS_TOKEN || process.env.NETLIFY_AUTH_TOKEN
    if (!siteID || !token) throw error
    return getStore({ name: STORE_NAME, siteID, token })
  }
}

export class NetlifyBlobStore implements BlobStore {
  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    const s = store()
    const bytes = new Uint8Array(data)
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    await s.set(key, arrayBuffer, {
      metadata: { mimeType: contentType },
    })
  }

  async get(key: string): Promise<StoredFile | null> {
    const s = store()
    const data = await s.get(key, { type: 'arrayBuffer' })
    if (!data) return null
    const metadata = await s.getMetadata(key)
    return {
      buffer: Buffer.from(data),
      contentType: (metadata?.metadata?.mimeType as string | undefined) || 'application/pdf',
      name: key,
    }
  }

  async delete(key: string): Promise<void> {
    const s = store()
    await s.delete(key)
  }
}
