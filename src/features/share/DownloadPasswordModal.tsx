import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import { errorMessageFromBlob, errorShapeFromBlob, errorStatus } from '@/lib/http'
import { saveBlob } from '@/lib/download'
import { checkAttempts, downloadPublicResume, type AttemptInfo } from './api'

interface Props {
  open: boolean
  onClose: () => void
  publicId: string
}

interface TurnstileWindow extends Window {
  onTurnstileSuccess?: (token: string) => void
}

function formatTime(ms: number): string {
  const hours = Math.floor(ms / (1000 * 60 * 60))
  const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60))
  return `${hours}h ${minutes}m`
}

export default function DownloadPasswordModal({ open, onClose, publicId }: Props) {
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [attemptInfo, setAttemptInfo] = useState<AttemptInfo | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)

  useEffect(() => {
    ;(window as TurnstileWindow).onTurnstileSuccess = (token: string) => setTurnstileToken(token)
    return () => {
      delete (window as TurnstileWindow).onTurnstileSuccess
    }
  }, [])

  useEffect(() => {
    if (!open) return
    checkAttempts(publicId)
      .then(setAttemptInfo)
      .catch(() => undefined)
  }, [open, publicId])

  const handleClose = () => {
    setPassword('')
    setTurnstileToken(null)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) {
      toast.error('Please enter the password')
      return
    }
    setLoading(true)
    try {
      const { blob, filename } = await downloadPublicResume(
        publicId,
        password,
        turnstileToken || undefined,
      )
      saveBlob(blob, filename)
      toast.success('Resume downloaded')
      handleClose()
    } catch (error) {
      const shape = await errorShapeFromBlob(error)
      const status = errorStatus(error)
      if (status === 429) {
        setAttemptInfo({
          locked: true,
          remainingAttempts: 0,
          timeRemaining: shape?.timeRemaining ?? 0,
        })
        toast.error('Too many attempts. Please try again later.')
      } else if (status === 401) {
        const remaining = shape?.remainingAttempts ?? 0
        setAttemptInfo({ locked: false, remainingAttempts: remaining, timeRemaining: 0 })
        toast.error(`Incorrect password. ${remaining} attempts remaining.`)
      } else {
        toast.error(await errorMessageFromBlob(error))
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Enter password">
      {attemptInfo?.locked ? (
        <div className="text-center py-6">
          <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Temporarily locked</h3>
          <p className="text-gray-400 mb-3">Too many failed attempts. Try again in:</p>
          <p className="text-2xl font-bold text-red-400">{formatTime(attemptInfo.timeRemaining)}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="download-password" className="block text-gray-300 mb-2 font-medium">Password</label>
            <input
              id="download-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Enter password"
              disabled={loading}
            />
          </div>

          {attemptInfo && (
            <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
              <p className="text-blue-300 text-sm">
                Attempts remaining: <span className="font-bold">{attemptInfo.remainingAttempts}/3</span>
              </p>
            </div>
          )}

          {import.meta.env.VITE_TURNSTILE_SITE_KEY && (
            <div className="flex justify-center">
              <div
                className="cf-turnstile"
                data-sitekey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
                data-callback="onTurnstileSuccess"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
          >
            {loading ? 'Downloading...' : 'Download resume'}
          </button>
        </form>
      )}
    </Modal>
  )
}
