import { http } from '@/lib/http'

export type AccessMode = 'private' | 'password' | 'public'

export interface ResumeVersion {
  id: string
  resumeId: string
  version: number
  versionLabel: string
  isLatest: boolean
  name: string
  mimeType: string
  size: number
  date: string
  createdTime: string
}

export interface ResumeSummary {
  id: string
  publicId: string
  title: string
  accessMode: AccessMode
  versionCount: number
  latestVersion: {
    id: string
    name: string
    versionLabel: string
    date: string
    size: number
  } | null
  updatedAt: string
}

export interface ResumeDetail extends ResumeSummary {
  hasAccessPassword: boolean
  versions: ResumeVersion[]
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

export async function listResumes(): Promise<ResumeSummary[]> {
  const res = await http.get<{ resumes: ResumeSummary[] }>('/.netlify/functions/resumes')
  return res.data.resumes
}

export async function createResume(input: {
  title: string
  accessMode: AccessMode
  accessPassword?: string
}): Promise<ResumeDetail> {
  const res = await http.post<{ resume: ResumeDetail }>('/.netlify/functions/resumes', input)
  return res.data.resume
}

export async function getResume(id: string): Promise<ResumeDetail> {
  const res = await http.get<{ resume: ResumeDetail }>('/.netlify/functions/resume', {
    params: { id },
  })
  return res.data.resume
}

export async function updateResume(
  id: string,
  input: { title?: string; accessMode?: AccessMode; accessPassword?: string | null },
): Promise<ResumeDetail> {
  const res = await http.patch<{ resume: ResumeDetail }>('/.netlify/functions/resume', input, {
    params: { id },
  })
  return res.data.resume
}

export async function deleteResume(id: string): Promise<void> {
  await http.delete('/.netlify/functions/resume', { params: { id } })
}

export async function uploadResume(
  resumeId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<ResumeVersion> {
  const form = new FormData()
  form.append('resumeId', resumeId)
  form.append('resume', file)
  const res = await http.post<{ version: ResumeVersion }>(
    '/.netlify/functions/upload-resume',
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress(event) {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded * 100) / event.total))
        }
      },
    },
  )
  return res.data.version
}

export async function downloadOwnResume(
  resumeId: string,
  versionId?: string,
): Promise<DownloadPayload> {
  const res = await http.post(
    '/.netlify/functions/download-resume',
    { resumeId, versionId },
    { responseType: 'blob' },
  )
  return {
    blob: res.data as Blob,
    filename: filenameFromDisposition(res.headers['content-disposition'], 'resume.pdf'),
  }
}
