import axios, { AxiosError } from 'axios'

const TOKEN_KEY = 'resume_vault_token'

let authToken: string | null = readToken()

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string | null): void {
  authToken = token
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // sessionStorage unavailable; keep in-memory token
  }
}

export function getAuthToken(): string | null {
  return authToken ?? readToken()
}

export const http = axios.create({
  baseURL: '/',
  timeout: 60000,
})

http.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

interface ApiErrorShape {
  error?: string
  remainingAttempts?: number
  timeRemaining?: number
  locked?: boolean
}

export function errorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data as ApiErrorShape | undefined
    return data?.error || err.message
  }
  if (err instanceof Error) return err.message
  return 'Unknown error'
}

export async function errorMessageFromBlob(err: unknown): Promise<string> {
  if (err instanceof AxiosError) {
    const data = err.response?.data
    if (data instanceof Blob) {
      try {
        const parsed = JSON.parse(await data.text()) as ApiErrorShape
        if (parsed.error) return parsed.error
      } catch {
        // fall through
      }
    }
    return errorMessage(err)
  }
  return errorMessage(err)
}

export function errorShape(err: unknown): ApiErrorShape | null {
  if (err instanceof AxiosError) {
    const data = err.response?.data
    if (data && typeof data === 'object' && !(data instanceof Blob)) {
      return data as ApiErrorShape
    }
  }
  return null
}

export async function errorShapeFromBlob(err: unknown): Promise<ApiErrorShape | null> {
  if (err instanceof AxiosError) {
    const data = err.response?.data
    if (data instanceof Blob) {
      try {
        return JSON.parse(await data.text()) as ApiErrorShape
      } catch {
        return null
      }
    }
    if (data && typeof data === 'object') return data as ApiErrorShape
  }
  return null
}

export function errorStatus(err: unknown): number | null {
  if (err instanceof AxiosError) return err.response?.status ?? null
  return null
}
