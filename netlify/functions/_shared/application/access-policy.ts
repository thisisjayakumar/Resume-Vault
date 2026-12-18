import type { AccessMode, Resume } from '../domain/types'
import { verifyPasswordHash } from '../security'

export interface AccessCredential {
  password?: string
}

export interface AccessPolicy {
  authorize(resume: Resume, credential: AccessCredential): Promise<boolean>
}

export class PublicAccessPolicy implements AccessPolicy {
  async authorize(): Promise<boolean> {
    return true
  }
}

export class PasswordAccessPolicy implements AccessPolicy {
  async authorize(resume: Resume, credential: AccessCredential): Promise<boolean> {
    if (!resume.accessPasswordHash || !credential.password) return false
    return verifyPasswordHash(credential.password, resume.accessPasswordHash)
  }
}

export class PrivateAccessPolicy implements AccessPolicy {
  async authorize(): Promise<boolean> {
    return false
  }
}

export function buildAccessPolicies(): Record<AccessMode, AccessPolicy> {
  return {
    public: new PublicAccessPolicy(),
    password: new PasswordAccessPolicy(),
    private: new PrivateAccessPolicy(),
  }
}
