import { http } from '@/lib/http'

export type PublicAccessMode = 'password' | 'public'

export interface PublicResume {
  publicId: string
  title: string
  ownerDisplayName: string
  accessMode: PublicAccessMode
  latestVersion: {
    id: string
    name: string
    versionLabel: string
    date: string
    size: number
  } | null
  updatedAt: string
}

export interface AttemptInfo {
  locked: boolean
  remainingAttempts: number
  timeRemaining: number
}

export interface DownloadPayload {
  blob: Blob
  filename: string
}

function filenameFromDisposition(header: unknown, fallback: string): string {
  if (typeof header !== 'string') return fallback
  const match = /filename="?([^";]+)"?/i.exec(header)
  return match?.[1] || fallback
}

export async function getPublicResume(publicId: string): Promise<PublicResume> {
  const res = await http.get<{ resume: PublicResume }>('/.netlify/functions/public-resume', {
    params: { publicId },
  })
  return res.data.resume
}

export async function checkAttempts(publicId: string): Promise<AttemptInfo> {
  const res = await http.get<AttemptInfo>('/.netlify/functions/check-attempts', {
    params: { publicId },
  })
  return res.data
}

export async function downloadPublicResume(
  publicId: string,
  password?: string,
  turnstileToken?: string,
): Promise<DownloadPayload> {
  const res = await http.post(
    '/.netlify/functions/download-resume',
    { publicId, password, turnstileToken },
    { responseType: 'blob' },
  )
  return {
    blob: res.data as Blob,
    filename: filenameFromDisposition(res.headers['content-disposition'], 'resume.pdf'),
  }
}
