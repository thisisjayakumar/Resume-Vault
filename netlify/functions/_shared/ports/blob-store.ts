import type { StoredFile } from '../domain/types'

export interface BlobStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<StoredFile | null>
  delete(key: string): Promise<void>
}

export interface TurnstileVerifier {
  verify(token: string | undefined, ip: string): Promise<boolean>
}
