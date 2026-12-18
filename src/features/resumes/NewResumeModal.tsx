import { useState } from 'react'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import { errorMessage } from '@/lib/http'
import { createResume, type AccessMode, type ResumeDetail } from './api'

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (resume: ResumeDetail) => void
}

export default function NewResumeModal({ open, onClose, onCreated }: Props) {
  const [title, setTitle] = useState('')
  const [accessMode, setAccessMode] = useState<AccessMode>('private')
  const [accessPassword, setAccessPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const resume = await createResume({
        title,
        accessMode,
        accessPassword: accessMode === 'password' ? accessPassword : undefined,
      })
      toast.success('Resume created')
      setTitle('')
      setAccessMode('private')
      setAccessPassword('')
      onCreated(resume)
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New resume">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-resume-title" className="block text-gray-300 mb-2 font-medium">Title</label>
          <input
            id="new-resume-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="e.g. Backend Resume"
            disabled={loading}
          />
        </div>
        <div>
          <label htmlFor="new-resume-mode" className="block text-gray-300 mb-2 font-medium">Sharing</label>
          <select
            id="new-resume-mode"
            value={accessMode}
            onChange={(e) => setAccessMode(e.target.value as AccessMode)}
            className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary"
            disabled={loading}
          >
            <option value="private" className="bg-[#1a1a2e]">Private — only me</option>
            <option value="password" className="bg-[#1a1a2e]">Password-protected link</option>
            <option value="public" className="bg-[#1a1a2e]">Public link</option>
          </select>
        </div>
        {accessMode === 'password' && (
          <div>
            <label htmlFor="new-resume-password" className="block text-gray-300 mb-2 font-medium">Access password</label>
            <input
              id="new-resume-password"
              type="password"
              required
              value={accessPassword}
              onChange={(e) => setAccessPassword(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Shared download password"
              disabled={loading}
            />
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
        >
          {loading ? 'Creating...' : 'Create resume'}
        </button>
      </form>
    </Modal>
  )
}
