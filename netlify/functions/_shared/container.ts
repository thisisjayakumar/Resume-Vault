import { connectToDatabase } from './infra/mongo-client'
import { repositories } from './infra/mongo-repositories'
import { NetlifyBlobStore } from './infra/netlify-blob-store'
import { CloudflareTurnstileVerifier } from './infra/turnstile'
import { RateLimitService } from './application/rate-limit-service'
import { AuthService } from './application/auth-service'
import { ResumeService } from './application/resume-service'
import { DownloadService } from './application/download-service'

export interface Container {
  authService: AuthService
  resumeService: ResumeService
  downloadService: DownloadService
  rateLimitService: RateLimitService
}

function createContainer(db: Awaited<ReturnType<typeof connectToDatabase>>['db']): Container {
  const repos = repositories(db)
  const blobs = new NetlifyBlobStore()
  const turnstile = new CloudflareTurnstileVerifier()
  const rateLimitService = new RateLimitService(repos.attempts)
  const authService = new AuthService(repos.users, rateLimitService)
  const resumeService = new ResumeService(repos.users, repos.resumes, repos.versions, blobs)
  const downloadService = new DownloadService(
    repos.resumes,
    repos.versions,
    blobs,
    turnstile,
    rateLimitService,
  )
  return { authService, resumeService, downloadService, rateLimitService }
}

let cached: Container | null = null

export async function getContainer(): Promise<Container> {
  if (cached) return cached
  const { db } = await connectToDatabase()
  cached = createContainer(db)
  return cached
}
