import { useState } from 'react'
import toast from 'react-hot-toast'
import type { AccessMode } from './api'

interface Props {
  publicId: string
  accessMode: AccessMode
}

export default function ShareLinkBox({ publicId, accessMode }: Props) {
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/r/${publicId}`
  const enabled = accessMode !== 'private'

  const copy = async () => {
    if (!enabled) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast.success('Share link copied')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }

  return (
    <div className="rounded-xl bg-white/5 p-4">
      <p className="text-sm text-gray-300 mb-2 font-medium">Share link</p>
      {enabled ? (
        <div className="flex items-center gap-2">
          <input
            readOnly
            value={link}
            aria-label="Share link"
            className="min-w-0 flex-1 bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm text-gray-200"
          />
          <button
            type="button"
            onClick={copy}
            className="shrink-0 px-4 py-2 bg-white/10 text-white text-sm rounded-lg hover:bg-white/20 transition-colors"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      ) : (
        <p className="text-sm text-gray-500">
          Private resume — switch sharing mode to create a share link.
        </p>
      )}
    </div>
  )
}
